import { bodyTurn, toBody } from "@/shared/utils/localDown";
import { Container, Graphics, type Application } from "pixi.js";
import { GAME_PALETTE } from "@/shared/config/gamePalette";
import {
  createTerrainView,
  isSolidAt,
  syncTerrainView,
  type TerrainView,
} from "@/features/arena/api/arenaApi";
import {
  createBackdropView,
  destroyBackdropView,
  rebakeBackdropView,
  syncBackdropView,
  type BackdropView,
} from "@/features/backdrop/api/backdropApi";
import { resolveBackdropTheme } from "@/features/backdrop-themes/api/backdropThemesApi";
import {
  createPlayersView,
  PANIC_PUPIL_SCALE,
  syncPlayersView,
  type BlobPoseOverlay,
  type BlobWeapon,
  type PlayersView,
} from "@/features/blob-look/api/blobLookApi";
import { bodyCenter, stepPlayers, type PlayerState } from "@/features/player/api/playerApi";
import {
  createKnockoutView,
  createKnockoutWorld,
  CRUSH_PANCAKE,
  knockoutBodies,
  knockoutHeadPoints,
  noteKnockoutEvents,
  stepKnockouts,
  syncKnockoutView,
  type KnockoutBody,
  type KnockoutView,
  type KnockoutWorld,
} from "@/features/knockout/api/knockoutApi";
import {
  applyCameraView,
  cameraShakeOffset,
  computeCameraView,
  createCameraShake,
  type CameraShake,
  type CameraView,
  type Viewport,
} from "@/features/camera/api/cameraApi";
import {
  createCombatView,
  syncCombatView,
  weaponTunables,
  type CombatView,
} from "@/features/combat/api/combatApi";
import {
  createEffectsView,
  createFeelState,
  hurtBlobPoses,
  readFeelCues,
  syncEffectsView,
  type EffectsView,
  type FeelState,
  type HurtTunables,
} from "@/features/effects/api/effectsApi";
import { isCarried } from "@/shared/utils/streamRide";
import { prefersReducedMotion } from "@/shared/utils/reducedMotion";
import { createBombsView, syncBombsView, type BombsView } from "@/features/bombs/api/bombsApi";
import {
  createDressingView,
  syncDressingView,
  type DressingView,
} from "@/features/ground-dressing/api/groundDressingViewApi";
import { createDrainView, syncDrainView, type DrainView } from "@/features/drain/api/drainApi";
import {
  createStreamsView,
  syncStreamsView,
  type StreamsView,
} from "@/features/streams/api/streamsViewApi";
import { blastReach } from "@/shared/utils/blastPower";
import type { Vec2 } from "@/shared/types/gameGeometry.types";
import {
  createCollectiblesView,
  syncCollectiblesView,
  type CollectiblesView,
} from "@/features/collectibles/api/collectiblesApi";
import {
  createFixedPickupsView,
  syncFixedPickupsView,
  type FixedPickupsView,
} from "@/features/fixed-pickups/api/fixedPickupsApi";
import {
  createDiveView,
  diveBlobPoses,
  syncDiveView,
  type DiveView,
} from "@/features/dive/api/diveApi";
import { createFireView, syncFireView, type FireView } from "@/features/fire/api/fireApi";
import {
  createPhysicsObjectsView,
  syncPhysicsObjectsView,
  type PhysicsObjectsView,
} from "@/features/physics-objects/api/physicsObjectsApi";
import { createKartsView, syncKartsView, type KartsView } from "@/features/karts/api/kartsApi";
import {
  burningBlobPoses,
  createBlobFireView,
  syncBlobFireView,
  type BlobFireView,
} from "@/features/blob-fire/api/blobFireApi";
import {
  createIceView,
  frozenBlobPoses,
  syncIceView,
  type IceView,
} from "@/features/ice/api/iceApi";
import { isReadyPhase, playersInPlay, type GameState } from "@/features/match/services/gameSim";
import { leadingSlots } from "@/features/match/services/matchRules";
import {
  createMoveHintsView,
  syncMoveHintsView,
  type MoveHint,
  type MoveHintsView,
} from "@/features/move-hints/api/moveHintsApi";
import {
  createHudView,
  hudBandHeight,
  syncHudView,
  type HudView,
} from "@/features/match/services/hudRenderer";

/** The element layers: fire on the ground, blobs on fire, frozen ground and its ray. */
const createElementViews = () => ({
  fire: createFireView(),
  blobFire: createBlobFireView(),
  ice: createIceView(),
});

/**
 * Composes the render layers. Scene graph:
 *   stage
 *   ├─ backdrop (screen units: the level's theme — sky, sun or moon, parallax bands, particles)
 *   ├─ world   (camera transform; world units)
 *   │  ├─ terrain   (arena: solid slabs, breakable tiles)
 *   │  ├─ what lies on the ground: patterns and faces (ground-dressing)
 *   │  ├─ drains in space (drain), streams through the air (streams)
 *   │  ├─ contact shadows: weapon crates (collectibles), rockets (combat), players (player)
 *   │  ├─ weapon crates (collectibles), headbutt resets and health pickups (fixed-pickups),
 *   │  │  point orbs and pickup bursts (collectibles), falling bombs and their landing rings
 *   │  │  (bombs, survival rule)
 *   │  ├─ physics objects: balls with their shadows, flames, frost, pop rings (physics-objects)
 *   │  ├─ effects (debris, explosions, rocket-hit pops, blocked rings, lost chunks — effects)
 *   │  ├─ knockouts (goo droplets, loose helmets and tubes — knockout; its goo stains sit right above the terrain)
 *   │  ├─ rockets (+ trails — combat)
 *   │  ├─ dive effects (dive impact pops)   (dive)
 *   │  ├─ low health (pulsing outline + sweat under a blob at 1 chunk — combat)
 *   │  ├─ players   (player; above effects so they never cover a player outline; protected
 *   │  │             players blink inside a dashed ring)
 *   │  ├─ effects front (the front puffs of a blast, the one effect drawn over players — effects)
 *   │  └─ combat overlay (health chunks above each player, popping on a loss)
 *   ├─ move hints (screen units: key bubbles over the players' own blobs — move-hints)
 *   └─ hud     (screen units: timer card, player cards, opening words — hudRenderer)
 * Players waiting to respawn are not drawn and not framed by the camera. A knocked-out blob that is
 * still flying or squashing (knockout feature) is drawn by the player layer under its own id.
 * Order follows DESIGN_LANGUAGE.md § 5. Each feature owns its layer's create/sync pair; this
 * file only orders and drives them. The camera is computed first, so every layer gets this
 * frame's zoom for its outline width clamp (DESIGN_LANGUAGE § 3).
 *
 * Game feel (DESIGN_LANGUAGE § 6), all render-only: `feel` turns new combat events and roll
 * bounces into hit flashes, helmet kicks and `shake` kicks; the shake offset is added when the
 * camera is applied (none under the OS reduced-motion setting); after a hard hit the world view
 * holds still for `feel.hitStop` (the sim keeps running, the HUD keeps drawing).
 */
export interface GameRenderer {
  backdrop: BackdropView;
  world: Container;
  terrain: TerrainView;
  dressing: DressingView;
  players: PlayersView;
  /** Under the blobs before "GO!": a ring in each player's colour. */
  readyRings: Graphics;
  combat: CombatView;
  effects: EffectsView;
  knockouts: KnockoutView;
  /** Knockout simulation (render-only): flying blobs, goo, loose pieces. */
  knockout: KnockoutWorld;
  collectibles: CollectiblesView;
  fixedPickups: FixedPickupsView;
  bombs: BombsView;
  drain: DrainView;
  streams: StreamsView;
  dive: DiveView;
  fire: FireView;
  blobFire: BlobFireView;
  ice: IceView;
  physicsObjects: PhysicsObjectsView;
  karts: KartsView;
  moveHints: MoveHintsView;
  hud: HudView;
  camera: CameraView | null;
  feel: FeelState;
  shake: CameraShake;
}

export function createGameRenderer(
  app: Application,
  state: GameState,
  { computerSlots = [] }: { computerSlots?: readonly number[] } = {}
): GameRenderer {
  const world = new Container({ label: "world" });
  const backdrop = createBackdropView(
    app.renderer,
    resolveBackdropTheme(state.arena.level.settings.themeId)
  );
  const terrain = createTerrainView(state.arena);
  const dressing = createDressingView(state.arena.level.dressing);
  const players = createPlayersView(computerSlots);
  const combat = createCombatView();
  const effects = createEffectsView();
  const knockouts = createKnockoutView();
  const [collectibles, fixedPickups, bombs] = [
    createCollectiblesView(),
    createFixedPickupsView(),
    createBombsView(),
  ];
  const [dive, drain, streams] = [
    createDiveView(),
    createDrainView(),
    createStreamsView(state.arena.level.streams),
  ];
  const { fire, blobFire, ice } = createElementViews();
  const [physicsObjects, karts, readyRings] = [
    createPhysicsObjectsView(),
    createKartsView(),
    new Graphics({ label: "ready-rings", visible: false }),
  ];
  world.addChild(
    terrain.container,
    dressing.layer,
    // Goo stains colour the terrain itself; frozen ground and fire are drawn over them.
    knockouts.stainLayer,
    // Frozen ground under the flames: a fire next to ice stays readable.
    ice.terrainLayer,
    fire.terrainLayer,
    drain.layer,
    streams.layer,
    collectibles.shadows.container,
    combat.shadows.container,
    players.shadows,
    collectibles.crates,
    fixedPickups.container,
    collectibles.orbs,
    collectibles.bursts,
    bombs.rings,
    bombs.bombs,
    physicsObjects.container,
    effects.layer,
    knockouts.layer,
    combat.rockets,
    dive.effects,
    // The low-health pulse rings the blob from under it, never over its outline.
    combat.lowHealth,
    readyRings,
    players.container,
    // The front puffs of a blast: a blob in a blast stands inside the cloud (explosion-visual D5).
    effects.frontLayer,
    // Karts over the blobs: a seated driver's lower half sits inside the open tub (kart Q1).
    karts.container,
    fire.sprayLayer,
    blobFire.layer,
    ice.beamLayer,
    combat.overlay
  );

  const [moveHints, hud] = [createMoveHintsView(), createHudView()];
  app.stage.addChild(backdrop.root, world, moveHints.root, hud.root);
  return {
    backdrop,
    world,
    terrain,
    dressing,
    players,
    readyRings,
    combat,
    effects,
    knockouts,
    knockout: createKnockoutWorld(),
    collectibles,
    fixedPickups,
    bombs,
    drain,
    streams,
    dive,
    fire,
    blobFire,
    ice,
    physicsObjects,
    karts,
    moveHints,
    hud,
    camera: null,
    feel: createFeelState(),
    shake: createCameraShake(),
  };
}

/** Takes the round's own layers off the stage, with the textures it baked. */
export function destroyGameRenderer(renderer: GameRenderer): void {
  destroyBackdropView(renderer.backdrop);
  const { world, moveHints, hud } = renderer;
  for (const root of [world, moveHints.root, hud.root]) root.destroy({ children: true });
}

/** Bakes the round's textures again (after a lost WebGL context); everything else recovers itself. */
export function rebakeGameRenderer(app: Application, renderer: GameRenderer): void {
  renderer.backdrop = rebakeBackdropView(app.renderer, renderer.backdrop);
}

/**
 * Held weapons by player id, as the blobs show them: the weapon's tube, and how ready the next
 * shot is (1 − cooldown / fire cooldown) for the muzzle light (weapon-visuals D3).
 */
const blobWeapons = (state: GameState): Map<string, BlobWeapon> => {
  const weapons = new Map<string, BlobWeapon>();
  for (const [id, fighter] of state.combat.fighters) {
    if (!fighter.weapon) continue;
    const { itemId } = fighter.weapon;
    const { fireCooldown } = weaponTunables(state.tunables, itemId);
    const ready = fireCooldown > 0 ? 1 - fighter.attackCooldown / fireCooldown : 1;
    weapons.set(id, { itemId, ready });
  }
  return weapons;
};

/** Ids of the players holding a torch: the fire layer draws the idle flame on their nozzle. */
const torchHolderIds = (weapons: ReadonlyMap<string, BlobWeapon>): Set<string> => {
  const ids = new Set<string>();
  for (const [id, weapon] of weapons) if (weapon.itemId === "torch") ids.add(id);
  return ids;
};

/** Slots that wear the crown; survival has no score to lead by (leader-crown D1, D2). */
function crownedSlots({ survival, round, rules, players }: GameState): Set<number> {
  if (survival) return new Set();
  // In a duel nobody leads any more; the crown comes back for whoever wins it (tie-duel D4).
  if (round.duel) return new Set(round.winners.length === 1 ? round.winners : []);
  return new Set(
    leadingSlots(
      rules.scores,
      players.map((player) => player.slot)
    )
  );
}

/** Ids of players whose spawn protection is still running. */
const protectedIds = (state: GameState): Set<string> => {
  const ids = new Set<string>();
  // Before "GO!" everyone is safe: the find-yourself ring says so, a blink would hide the blob.
  if (isReadyPhase(state)) return ids;
  for (const [id, fighter] of state.combat.fighters) {
    if (fighter.invulnerableUntil > state.timeSeconds) ids.add(id);
  }
  return ids;
};

/** The ring that shows each player its blob before "GO!", in units of the blob's height. */
const READY_RING = { radius: 1.05, width: 0.12, outline: 0.05 };

/** Draws the ready rings in the player colours; gone from "GO!" on (round-flow D1). */
function syncReadyRings(rings: Graphics, state: GameState, inPlay: readonly PlayerState[]): void {
  rings.visible = isReadyPhase(state);
  if (!rings.visible) return;
  rings.clear();
  for (const player of inPlay) {
    const unit = state.tunables.player.height;
    const center = bodyCenter(player);
    const color = GAME_PALETTE.players[player.slot % GAME_PALETTE.players.length];
    for (const stroke of [
      { width: (READY_RING.width + READY_RING.outline * 2) * unit, color: GAME_PALETTE.ink },
      { width: READY_RING.width * unit, color },
    ]) {
      rings.circle(center.x, center.y, READY_RING.radius * unit).stroke(stroke);
    }
  }
}

/** How far each holding player is into the respawn hold, 0–1 (owner, never-stuck). */
const respawnHolds = (state: GameState): Map<string, number> => {
  const holds = new Map<string, number>();
  const full = state.tunables.match.selfRespawnHoldSeconds;
  for (const player of state.players) {
    if (player.respawnHoldSeconds > 0) holds.set(player.id, player.respawnHoldSeconds / full);
  }
  return holds;
};

/**
 * The hurt pose (hurt-feedback D1) lies over whatever the blob already wears (a burning hop, a
 * dive, a squeeze): its squash multiplies in and the eyes squeeze shut.
 */
function addHurtPoses(
  overlays: Map<string, BlobPoseOverlay>,
  frame: { hits: FeelState["hits"]; nowMs: number; hurt: HurtTunables }
): void {
  for (const [id, hurt] of hurtBlobPoses(frame.hits, frame)) {
    const base = overlays.get(id) ?? { rotation: 0, sx: 1, sy: 1 };
    overlays.set(id, {
      ...base,
      sx: base.sx * hurt.sx,
      sy: base.sy * hurt.sy,
      eyesShut: hurt.eyesShut,
    });
  }
}

/** Pose overlays: a burning blob's panic hop, under the dive's pose when it dives (that puts it out). */
const blobOverlays = (
  state: GameState,
  frame: { inPlay: readonly PlayerState[]; nowMs: number; hits: FeelState["hits"] }
): Map<string, BlobPoseOverlay> => {
  const overlays = burningBlobPoses(state.blobFire, { players: frame.inPlay, nowMs: frame.nowMs });
  for (const [id, pose] of diveBlobPoses(state.dive, state.tunables, frame.inPlay))
    overlays.set(id, pose);
  // A frozen blob holds still in its block, whatever else it was doing.
  const frozen = frozenBlobPoses(state.ice, {
    players: frame.inPlay,
    timeSeconds: state.timeSeconds,
  });
  for (const [id, pose] of frozen) overlays.set(id, pose);
  for (const player of frame.inPlay) {
    if (player.squeeze && !overlays.has(player.id))
      overlays.set(player.id, squeezePose(player.squeeze, player.down));
  }
  addHurtPoses(overlays, { hits: frame.hits, nowMs: frame.nowMs, hurt: state.tunables.feel.hurt });
  return overlays;
};

/** Longest a squeezed blob stretches along the gap (it goes past the squash band, owner #64). */
const SQUEEZE_STRETCH_MAX = 1.6;

/**
 * A blob squeezed by a moving part (owner change round on #64): narrow across the squeeze, taller
 * along it, axis-aligned so the eyes stay upright; it springs back when the squeeze ends. The
 * eyes keep their size (the player renderer) and show the burning blob's panic (owner, squish-eyes).
 */
function squeezePose(
  squeeze: NonNullable<PlayerState["squeeze"]>,
  down: PlayerState["down"]
): BlobPoseOverlay {
  const along = Math.min(SQUEEZE_STRETCH_MAX, 1 / squeeze.scale);
  const across = squeeze.scale;
  const normal = toBody(down, { x: squeeze.nx, y: squeeze.ny });
  return Math.abs(normal.x) >= Math.abs(normal.y)
    ? { rotation: 0, sx: across, sy: along, pupilScale: PANIC_PUPIL_SCALE }
    : { rotation: 0, sx: along, sy: across, pupilScale: PANIC_PUPIL_SCALE };
}

interface LayerFrame {
  inPlay: ReturnType<typeof playersInPlay>;
  nowMs: number;
  /** Render frame length, seconds (steps the knockouts). */
  dt: number;
  /** Camera zoom this frame (outline width clamp). */
  zoom: number;
  hits: FeelState["hits"];
}

/** Render frames longer than this step the knockouts as if they were this long (tab switches). */
const MAX_KNOCKOUT_DT = 0.05;

/**
 * Starts knockouts for new eliminations and advances them (render-only). A flung knockout rolls
 * with the player controller's own shared roll (`stepPlayers` on its copy of the victim, no
 * input), so it tumbles, bounces and rolls downhill exactly like a hit blob.
 */
function stepKnockoutLayer(renderer: GameRenderer, state: GameState, dt: number): void {
  const { tunables } = state;
  const { terrain } = state.arena;
  noteKnockoutEvents(renderer.knockout, {
    events: state.combat.events,
    victims: state.players,
    weaponOf: (id) => state.combat.fighters.get(id)?.weapon?.itemId ?? null,
    tunables,
  });
  stepKnockouts(renderer.knockout, {
    dt: Math.min(dt, MAX_KNOCKOUT_DT),
    world: tunables.world,
    solidAt: (x, y) => isSolidAt(terrain, x, y),
    roll: (body, h) => stepPlayers({ players: [body], inputs: [], terrain, tunables, dt: h }),
    movers: terrain.movers,
    tunables: tunables.feel.knockout,
    respawnDelaySeconds: tunables.match.respawnDelaySeconds,
  });
}

/** Blobs the player layer draws: the players in play, plus knocked-out blobs still flying. */
interface BlobFrame {
  players: PlayerState[];
  overlays: Map<string, BlobPoseOverlay>;
  weapons: Map<string, BlobWeapon>;
  hits: FeelState["hits"];
}

/**
 * Each flying knockout is its rolling copy of the victim under its own id, wearing the victim's
 * weapon and hit flash; the squash is a pose overlay.
 */
function blobFrame(renderer: GameRenderer, state: GameState, frame: LayerFrame): BlobFrame {
  const blobs: BlobFrame = {
    players: [...frame.inPlay],
    overlays: blobOverlays(state, { inPlay: frame.inPlay, nowMs: frame.nowMs, hits: frame.hits }),
    weapons: blobWeapons(state),
    hits: new Map(frame.hits),
  };
  const tunables = state.tunables.feel.knockout;
  for (const body of knockoutBodies(renderer.knockout, tunables)) {
    addKnockoutBlob(blobs, { body, squash: tunables.squash });
  }
  return blobs;
}

function addKnockoutBlob(
  blobs: BlobFrame,
  { body, squash }: { body: KnockoutBody; squash: { sx: number; sy: number } }
): void {
  const { id, victimId } = body;
  blobs.players.push({ ...body.player, id });
  const weapon = blobs.weapons.get(victimId);
  if (weapon) blobs.weapons.set(id, weapon);
  const hit = blobs.hits.get(victimId);
  if (hit) blobs.hits.set(id, hit);
  if (body.pancake) {
    // Crushed flat by a moving part (owner, moving-parts B3): thin across the squeeze.
    blobs.overlays.set(id, {
      rotation: Math.atan2(body.pancake.ny, body.pancake.nx) - bodyTurn(body.player.down),
      sx: CRUSH_PANCAKE.across,
      sy: CRUSH_PANCAKE.along,
      pupilScale: CRUSH_PANCAKE.pupilScale,
    });
    return;
  }
  if (body.squash <= 0) return;
  const k = body.squash;
  blobs.overlays.set(id, { rotation: 0, sx: 1 + (squash.sx - 1) * k, sy: 1 + (squash.sy - 1) * k });
}

/** Round marks: ready rings, sky drops (orbs, crates, bursts, falling bombs) and the level's fixed pickups. */
function syncRoundLayers(renderer: GameRenderer, state: GameState, frame: LayerFrame): void {
  const { nowMs, zoom } = frame;
  syncReadyRings(renderer.readyRings, state, frame.inPlay);
  syncCollectiblesView(renderer.collectibles, {
    collectibles: state.collectibles,
    size: state.tunables.collectibles.size,
    crateSize: state.tunables.combat.drops.size,
    feel: state.tunables.feel.pickup,
    terrain: state.arena.terrain,
    nowMs,
    zoom,
  });
  syncFixedPickupsView(renderer.fixedPickups, {
    pickups: state.fixedPickups,
    tunables: state.tunables,
    nowMs,
    zoom,
  });
  syncStreamsView(renderer.streams, {
    riders: frame.inPlay.map((player) => ({
      id: player.id,
      center: bodyCenter(player),
      catches: player.stream?.catchCount ?? 0,
      isIn: isCarried(player),
    })),
    timeSeconds: state.timeSeconds,
    flowSpeed: state.tunables.world.stream.speed,
    reducedMotion: prefersReducedMotion(),
  });
  syncDrainView(renderer.drain, {
    sources: state.tunables.world.sources ?? [],
    events: state.combat.events,
    timeSeconds: state.timeSeconds,
    zoom,
    reducedMotion: prefersReducedMotion(),
  });
  syncBombsView(renderer.bombs, {
    bombs: state.bombs?.list ?? [],
    size: state.tunables.bombs.size,
    terrain: state.arena.terrain,
    world: state.tunables.world,
    zoom,
    timeSeconds: state.timeSeconds,
    reducedMotion: prefersReducedMotion(),
  });
}

/** Syncs every world-space layer to the state. */
function syncWorldLayers(renderer: GameRenderer, state: GameState, frame: LayerFrame): void {
  const { inPlay, nowMs, zoom } = frame;
  stepKnockoutLayer(renderer, state, frame.dt);
  const blobs = blobFrame(renderer, state, frame);
  syncTerrainView(renderer.terrain, state.arena.terrain, zoom);
  syncDressingView(renderer.dressing, {
    dressing: state.arena.level.dressing,
    terrain: state.arena.terrain,
    blobs: inPlay.map(bodyCenter),
    events: state.combat.events,
    timeSeconds: state.timeSeconds,
    reducedMotion: prefersReducedMotion(),
  });
  syncIceView(renderer.ice, {
    ice: state.ice,
    terrain: state.arena.terrain,
    players: inPlay,
    blob: state.tunables.ice.blob,
    freezeRay: state.tunables.combat.freezeRay,
    nowMs,
    timeSeconds: state.timeSeconds,
    zoom,
  });
  syncFireView(renderer.fire, {
    fire: state.fire,
    terrain: state.arena.terrain,
    world: state.tunables.world,
    nowMs,
    players: inPlay,
    timeSeconds: state.timeSeconds,
    zoom,
    torchHolderIds: torchHolderIds(blobs.weapons),
    torchLength: state.tunables.combat.torch.length,
    burnSeconds: state.tunables.fire.burnSeconds,
  });
  syncBlobFireView(renderer.blobFire, {
    blobFire: state.blobFire,
    players: inPlay,
    world: state.tunables.world,
    nowMs,
    timeSeconds: state.timeSeconds,
    momentSeconds: state.tunables.fire.blob.momentSeconds,
  });
  syncKnockoutView(renderer.knockouts, {
    world: renderer.knockout,
    zoom,
    playerHeight: state.tunables.player.height,
    tunables: state.tunables.feel.knockout,
    respawnDelaySeconds: state.tunables.match.respawnDelaySeconds,
    antennaSlots: renderer.players.antennaSlots,
    terrain: state.arena.terrain,
  });
  syncPlayersView(renderer.players, blobs.players, {
    nowMs,
    protectedIds: protectedIds(state),
    respawnHolds: respawnHolds(state),
    overlays: blobs.overlays,
    weapons: blobs.weapons,
    zoom,
    hits: blobs.hits,
    helmet: state.tunables.feel.helmet,
    barrelPop: state.tunables.feel.barrelPop,
    feet: state.tunables.feel.feet,
    groundTilt: state.tunables.feel.groundTilt,
    crouch: state.tunables.player.crouch,
    crownedSlots: crownedSlots(state),
    reducedMotion: prefersReducedMotion(),
  });
  syncDiveView(renderer.dive, state.dive);
  syncPhysicsObjectsView(renderer.physicsObjects, {
    state: state.physicsObjects,
    terrain: state.arena.terrain,
    world: state.tunables.world,
    timeSeconds: state.timeSeconds,
    nowMs,
    zoom,
  });
  syncKartsView(renderer.karts, {
    karts: state.karts,
    physics: state.physicsObjects,
    timeSeconds: state.timeSeconds,
    nowMs,
    zoom,
    springTravel: state.tunables.karts.springTravel,
  });
  syncRoundLayers(renderer, state, frame);
  syncCombatView(renderer.combat, {
    combat: state.combat,
    players: frame.inPlay,
    timeSeconds: state.timeSeconds,
    maxHealth: state.tunables.combat.maxHealth,
    hurt: state.tunables.feel.hurt,
    terrain: state.arena.terrain,
    world: state.tunables.world,
    zoom,
    knockoutHeads: knockoutHeadPoints(renderer.knockout, state.tunables),
  });
  syncEffectsView(renderer.effects, {
    events: state.combat.events,
    timeSeconds: state.timeSeconds,
    world: state.tunables.world,
    zoom,
    reducedMotion: prefersReducedMotion(),
    chunkSeconds: state.tunables.feel.hurt.chunkSeconds,
  });
}

/**
 * Reads this frame's game-feel cues. `frozen`: a hit-stop holds the world view; `offset`: the
 * screen shake (none under the OS reduced-motion setting).
 */
function readFeel(
  renderer: GameRenderer,
  frame: { state: GameState; nowMs: number }
): { frozen: boolean; offset: Vec2 | undefined } {
  const { state, nowMs } = frame;
  // Decided before reading: the hit's own frame still draws (with its flash), then it holds.
  const frozen = renderer.camera !== null && nowMs < renderer.feel.hitStopUntilMs;
  const reducedMotion = prefersReducedMotion();
  readFeelCues(renderer.feel, {
    events: state.combat.events,
    bodies: state.players,
    nowMs,
    feel: state.tunables.feel,
    // The rocket's blast is the full-size reference for the explosion shake.
    fullBlastRadius: blastReach(state.tunables, state.tunables.combat.rocket.power),
    reducedMotion,
    shake: renderer.shake,
  });
  const offset = reducedMotion
    ? undefined
    : cameraShakeOffset(renderer.shake, { nowMs, settings: state.tunables.feel.shake });
  return { frozen, offset };
}

/** One rendered frame. `nowMs` and `camera` are for scripted capture (the trailer director). */
export interface RenderFrame {
  state: GameState;
  app: Application;
  dt: number;
  /** Animation clock, ms; the wall clock when left out. */
  nowMs?: number;
  /** A fixed view instead of framing the players in play. */
  camera?: CameraView;
  /** Key bubbles to show (the session's coach); none when left out. */
  moveHints?: readonly MoveHint[];
}

/** Draws the latest state (no interpolation, lap D6). Call once per rendered frame. */
export function renderGame(renderer: GameRenderer, frame: RenderFrame): void {
  const { state, app, dt } = frame;
  const viewport = { width: app.screen.width, height: app.screen.height };
  const nowMs = frame.nowMs ?? performance.now();
  const { frozen, offset } = readFeel(renderer, { state, nowMs });

  if (frozen && renderer.camera) {
    applyCameraView(renderer.world, renderer.camera, { viewport, offset });
    // The bubbles hold still with the blobs they point at.
    syncHudView(renderer.hud, { state, viewport });
    return;
  }

  const inPlay = playersInPlay(state);
  const camera = frame.camera ?? frameCamera(renderer, { state, inPlay, viewport, dt });
  renderer.camera = camera;
  const worldHeight = state.arena.level.worldSize.h;
  syncBackdropView(renderer.backdrop, { viewport, camera, worldHeight, nowMs });
  syncWorldLayers(renderer, state, {
    inPlay,
    nowMs,
    dt,
    zoom: camera.zoom,
    hits: renderer.feel.hits,
  });
  applyCameraView(renderer.world, camera, { viewport, offset });
  syncMoveHintsView(renderer.moveHints, {
    hints: frame.moveHints ?? [],
    players: inPlay,
    world: renderer.world,
    viewport,
    topInset: hudBandHeight(viewport),
    dt,
  });
  syncHudView(renderer.hud, { state, viewport });
}

/** Frames the players in play and remembers the view for the next frame. */
function frameCamera(
  renderer: GameRenderer,
  frame: { state: GameState; inPlay: LayerFrame["inPlay"]; viewport: Viewport; dt: number }
): CameraView {
  const { state, inPlay, viewport, dt } = frame;
  const { level } = state.arena;
  renderer.camera = computeCameraView({
    targets: inPlay.map((player) => ({ x: player.x, y: player.y })),
    bounds: { x: 0, y: 0, w: level.worldSize.w, h: level.worldSize.h },
    viewport,
    previous: renderer.camera,
    padding: state.tunables.camera.padding,
    dt,
    settings: state.tunables.camera,
  });
  return renderer.camera;
}
