import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import { bodyTurn, downAt } from "@/shared/utils/localDown";
import { Container, Graphics } from "pixi.js";
import { GAME_PALETTE, terrainSwatch } from "@/shared/config/gamePalette";
import { drawInkHeart } from "@/shared/services/heartRenderer";
import { inkColor } from "@/shared/utils/debugInk";
import { flyOffAlpha, flyOffPose, hashNoise } from "@/shared/utils/flyOff";
import { starPoints } from "@/shared/utils/shapeGeometry";
import { syncDisplayById } from "@/shared/utils/displaySync";
import { DESIGN_SCALE, outlineWidth } from "@/shared/utils/outlineWidth";
import type { CombatEvent } from "@/features/combat/api/combatApi";
import { BLAST_TIMING } from "@/features/effects/services/blastPose";
import {
  createBlastSprite,
  placeBlastSprite,
  type BlastSide,
} from "@/features/effects/services/blastRenderer";

/**
 * Effects layer (DESIGN_LANGUAGE § 5 step 6, under rockets and players), driven by combat sim events: explosions (the shared
 * blast, `blastRenderer.ts`; its front puffs sit on `frontLayer`, over the players),
 * impact pops where a player is hit, and cell-coloured debris where terrain was destroyed. Each
 * effect is drawn once from its sim event (keyed by `seq`); per frame only transforms and alpha
 * change, so the cost is independent of the effect's look. Stroke widths are the zoom-clamped
 * effect width at the moment the effect appears.
 */
export interface EffectsView {
  layer: Container;
  /** Over the players: the puffs of a blast that wrap around a blob (explosion-visual D5). */
  frontLayer: Container;
  blasts: Map<number, Container>;
  blastFronts: Map<number, Container>;
  pops: Map<number, Container>;
  /** Grey rings where a hit took nothing (crouched: blocked). */
  blocks: Map<number, Container>;
  /** Health chunks flying off a hurt blob, one per damage point. */
  chunks: Map<number, Container>;
  debris: Map<number, Container>;
}

export interface EffectsFrame {
  events: readonly CombatEvent[];
  timeSeconds: number;
  /** Where down is (`downAt`): debris and chunks fall that way. */
  world: GameTunables["world"];
  zoom: number;
  /** The OS reduced-motion setting: halves the blast's flash. */
  reducedMotion?: boolean;
  /** How long a lost chunk flies (`feel.hurt.chunkSeconds`). */
  chunkSeconds: number;
}

type EventOf<T extends CombatEvent["type"]> = Extract<CombatEvent, { type: T }>;

const POP = { seconds: 0.22, radius: 26 * DESIGN_SCALE };
const DEBRIS = { seconds: 0.5, size: 12 * DESIGN_SCALE, speed: 260, gravity: 900, spin: 9 };

export function createEffectsView(): EffectsView {
  return {
    layer: new Container({ label: "effects" }),
    frontLayer: new Container({ label: "effects-front" }),
    blasts: new Map(),
    blastFronts: new Map(),
    pops: new Map(),
    blocks: new Map(),
    chunks: new Map(),
    debris: new Map(),
  };
}

const inkStroke = (width: number) => ({
  width,
  color: inkColor("other"),
  join: "round" as const,
});

/** White eight-point pop with an ink edge where a hit lands. */
const drawPop = (width: number): Container =>
  new Graphics()
    .poly(starPoints(8, POP.radius, POP.radius * 0.55))
    .fill(GAME_PALETTE.hitFlash)
    .stroke(inkStroke(width));

/**
 * Blocked (hurt-feedback D1): a grey ring where a hit took nothing, so a crouched hit never
 * reads as a hurt. It widens and fades over the pop's time.
 */
const BLOCK_RADIUS = 14 * DESIGN_SCALE;
const drawBlock = (width: number): Container =>
  new Graphics()
    .circle(0, 0, BLOCK_RADIUS)
    .stroke({ width: width * 1.5, color: GAME_PALETTE.hud.caption });

/**
 * A lost health chunk (hurt-feedback D1): the over-head heart (health-pickups D2), big, in the
 * victim's colour. Sized like the earlier chunk pill (11 × 9 design units).
 */
const CHUNK = { w: 11 * DESIGN_SCALE, h: 10 * DESIGN_SCALE };
const drawChunks = (event: EventOf<"playerHit">, width: number): Container => {
  const root = new Container();
  const color = GAME_PALETTE.players[event.victimSlot % GAME_PALETTE.players.length]!;
  for (let i = 0; i < event.damage; i += 1) {
    root.addChild(
      drawInkHeart(new Graphics(), {
        x: 0,
        y: 0,
        w: CHUNK.w,
        h: CHUNK.h,
        fill: color,
        outline: width,
      })
    );
  }
  return root;
};

/** Pops each chunk up and out of the hit, falling and spinning (shared `flyOff`). */
function placeChunks(
  root: Container,
  event: EventOf<"playerHit">,
  at: { age: number; seconds: number; down: Vec2 }
): void {
  const { age, down } = at;
  root.position.set(event.x, event.y);
  root.alpha = flyOffAlpha(age, at.seconds);
  const count = root.children.length;
  root.children.forEach((piece, index) => {
    const pose = flyOffPose({ index, count, age, seed: event.seq, down });
    piece.position.set(pose.x, pose.y);
    piece.rotation = pose.rotation;
  });
}

/** Deterministic 0..1 noise from an event seq and a piece index (no RNG in render). */
const noise = hashNoise;

/** 5–8 cell-coloured squares with a grid-line edge (DESIGN_LANGUAGE § 6 Explosion debris). */
function drawDebris(event: EventOf<"terrainDestroyed">): Container {
  const root = new Container();
  const swatch = terrainSwatch(event.colorId);
  const count = 5 + (event.seq % 4);
  const half = DEBRIS.size / 2;
  for (let i = 0; i < count; i += 1) {
    root.addChild(
      new Graphics()
        .roundRect(-half, -half, DEBRIS.size, DEBRIS.size, DEBRIS.size * 0.25)
        .fill(i % 3 === 0 ? swatch.lip : swatch.fill)
        .stroke({ width: 0.8, color: swatch.seam })
    );
  }
  return root;
}

/**
 * Flies the pieces outward, up and back down (drawn upright, then turned to the down of the
 * place), spinning; fades over the last third.
 */
function placeDebris(
  root: Container,
  event: EventOf<"terrainDestroyed">,
  { age, down }: { age: number; down: Vec2 }
): void {
  root.rotation = bodyTurn(down);
  root.position.set(event.x, event.y);
  root.alpha = Math.min(1, 3 * (1 - age / DEBRIS.seconds));
  root.children.forEach((piece, i) => {
    const angle = -Math.PI / 2 + (noise(event.seq, i) - 0.5) * Math.PI * 1.6;
    const speed = DEBRIS.speed * (0.6 + 0.6 * noise(event.seq, i + 17));
    piece.position.set(
      Math.cos(angle) * speed * age,
      Math.sin(angle) * speed * age + 0.5 * DEBRIS.gravity * age * age
    );
    piece.rotation = (noise(event.seq, i + 31) - 0.5) * DEBRIS.spin * age * 2;
  });
}

function liveEvents<T extends CombatEvent["type"]>(
  frame: EffectsFrame,
  type: T,
  seconds: number
): EventOf<T>[] {
  return frame.events.filter(
    (event): event is EventOf<T> =>
      event.type === type && frame.timeSeconds - event.timeSeconds < seconds
  );
}

/** Matches the effects to the recent sim events. Call once per rendered frame. */
export function syncEffectsView(view: EffectsView, frame: EffectsFrame): void {
  const { timeSeconds } = frame;
  const width = outlineWidth("effect", frame.zoom).width;
  const age = (event: CombatEvent): number => timeSeconds - event.timeSeconds;
  syncDisplayById(view.debris, view.layer, {
    list: liveEvents(frame, "terrainDestroyed", DEBRIS.seconds),
    key: (event) => event.seq,
    create: drawDebris,
    place: (sprite, event) =>
      placeDebris(sprite, event, { age: age(event), down: downAt(frame.world, event) }),
  });
  const blasts = liveEvents(frame, "explosion", BLAST_TIMING.smokeSeconds);
  const syncBlasts = (side: BlastSide, sprites: Map<number, Container>, parent: Container): void =>
    syncDisplayById(sprites, parent, {
      list: blasts,
      key: (event) => event.seq,
      create: () => createBlastSprite(side),
      place: (sprite, event) => {
        sprite.position.set(event.x, event.y);
        placeBlastSprite(sprite, side, {
          radius: event.radius,
          seed: event.seq,
          age: age(event),
          outline: width,
          reducedMotion: frame.reducedMotion ?? false,
        });
      },
    });
  syncBlasts("back", view.blasts, view.layer);
  syncBlasts("front", view.blastFronts, view.frontLayer);
  syncDisplayById(view.pops, view.layer, {
    // Dive hits draw their own pop (features/dive); this one marks rocket and blast hits.
    list: liveEvents(frame, "playerHit", POP.seconds).filter(
      (event) => event.source !== "dive" && event.damage > 0
    ),
    key: (event) => event.seq,
    create: () => drawPop(width),
    place: (sprite, event) => {
      const t = age(event) / POP.seconds;
      sprite.position.set(event.x, event.y);
      sprite.scale.set(0.6 + 0.8 * t);
      sprite.rotation = t * 0.6;
      sprite.alpha = 1 - t * t;
    },
  });
  syncDisplayById(view.blocks, view.layer, {
    list: liveEvents(frame, "playerHit", POP.seconds).filter((event) => event.damage === 0),
    key: (event) => event.seq,
    create: () => drawBlock(width),
    place: (sprite, event) => {
      const t = age(event) / POP.seconds;
      sprite.position.set(event.x, event.y);
      sprite.scale.set(1 + t);
      sprite.alpha = 1 - t;
    },
  });
  syncDisplayById(view.chunks, view.layer, {
    list: liveEvents(frame, "playerHit", frame.chunkSeconds).filter((event) => event.damage > 0),
    key: (event) => event.seq,
    create: (event) => drawChunks(event, width),
    place: (sprite, event) =>
      placeChunks(sprite, event, {
        age: age(event),
        seconds: frame.chunkSeconds,
        down: downAt(frame.world, event),
      }),
  });
}
