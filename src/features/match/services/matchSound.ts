import {
  FINAL_MUSIC_SECONDS,
  musicTrackFor,
  type MusicTrackId,
} from "@/features/music/api/musicApi";
import { standingLives } from "@/features/survival/api/survivalApi";
import {
  readSoundCues,
  readSoundLoops,
  type AudioEngine,
  type SoundBurst,
  type SoundCursor,
  type SoundSnapshot,
  type SoundWorldSnapshot,
} from "@/features/sound/api/soundApi";
import type { Vec2 } from "@/shared/types/gameGeometry.types";
import { frozenVersionOf, getCellInfo, type TerrainGrid } from "@/features/arena/api/arenaApi";
import { burningCount } from "@/features/fire/api/fireApi";
import { thawedCount } from "@/features/ice/api/iceApi";
import { resolveCatalogEntry } from "@/features/content-catalog/api/contentCatalogApi";
import type { PlayerState } from "@/features/player/api/playerApi";
import { kartEngines } from "@/features/karts/api/kartsApi";
import { isInPlay } from "@/features/match/services/matchRules";
import type { GameState } from "@/features/match/services/gameSim";

/**
 * Catalog sound of the wall a dive bonked into: the first solid cell just past the body along the
 * dive's main axis, then its other axis (a diagonal dive can bonk on either). The sims stay
 * untouched: the bonk frame still has the blob pressed against the wall (material-sounds D3).
 */
export function bonkedMaterialSound(terrain: TerrainGrid, player: PlayerState, dir: Vec2): string {
  const center = { x: player.x, y: player.y - player.height / 2 };
  const reach = {
    x: player.width / 2 + terrain.cellSize / 2,
    y: player.height / 2 + terrain.cellSize / 2,
  };
  const probes =
    Math.abs(dir.x) >= Math.abs(dir.y)
      ? [
          { x: Math.sign(dir.x), y: 0 },
          { x: 0, y: Math.sign(dir.y) },
        ]
      : [
          { x: 0, y: Math.sign(dir.y) },
          { x: Math.sign(dir.x), y: 0 },
        ];
  for (const probe of probes) {
    if (probe.x === 0 && probe.y === 0) continue;
    const x = center.x + probe.x * reach.x;
    const y = center.y + probe.y * reach.y;
    const cell = getCellInfo(
      terrain,
      Math.floor(x / terrain.cellSize),
      Math.floor(y / terrain.cellSize)
    );
    if (cell) return resolveCatalogEntry("material", cell.materialId).entry?.sound ?? "none";
  }
  return "none";
}

/** A player's ice block counters (ice-frozen-blobs D2): frozen, cracks, blocks broken. */
const iceBlockCounts = (state: GameState, id: string) => ({
  frozenCount: state.ice.frozeCounts[id] ?? 0,
  iceCrackCount: state.ice.crackCounts[id] ?? 0,
  iceShatterCount: state.ice.shatterCounts[id] ?? 0,
});

/** The dive's monotonic per-player counts: headbutt resets taken, dash presses denied. */
const diveCounts = (state: GameState, id: string) => ({
  diveRefillCount: state.dive.refillCounts[id] ?? 0,
  diveDeniedCount: state.dive.deniedCounts[id] ?? 0,
});

/**
 * Fire and ice as sound hears them: who sprays what this step, how much burns, how much has
 * thawed by itself (the ice FIFO's head only moves forward) and the frozen-flag version.
 */
export function soundWorldOf(state: GameState): SoundWorldSnapshot {
  const { fire, ice } = state;
  return {
    timeSeconds: state.timeSeconds,
    torchSlots: fire.sprays.map((spray) => spray.slot),
    freezeSlots: ice.sprays.filter((spray) => spray.held).map((spray) => spray.slot),
    burningSamples: burningCount(fire),
    burningBlobs: state.blobFire.blobs.size,
    thawedSamples: thawedCount(ice),
    frozenVersion: frozenVersionOf(state.arena.terrain),
    beamClashes: state.combat.beamClashes.length,
    crateLandings: state.collectibles.crates.landCount,
    bombWave: state.bombs?.wave.number ?? 0,
    duelBouts: state.round.duel?.bouts ?? 0,
    objectMomentCount: state.physicsObjects.momentCount,
    objectSounds: state.physicsObjects.moments.map((moment) => ({
      seq: moment.seq,
      soundId: moment.soundId,
      // A bounce is as loud as it was hard (never silent once heard); other moments at full.
      gain: moment.kind === "bounce" ? 0.35 + 0.65 * moment.strength : 1,
    })),
    kartEngines: kartEngines(state.karts, { players: state.players, tunables: state.tunables }),
  };
}

/**
 * What the sound feature reads from one frame of the match. Only the match knows `GameState`,
 * so it hands sound a flat snapshot of the slices it needs (players, dive, combat events, round).
 */
export function soundSnapshotOf(
  state: GameState,
  bursts: readonly SoundBurst[] = []
): SoundSnapshot {
  return {
    players: state.players.map((player) => {
      const dive = state.dive.motions[player.id];
      return {
        slot: player.slot,
        jumpCount: player.jumpCount,
        wallJumpCount: player.wallJumpCount,
        landCount: player.landCount,
        lastLandingSpeed: player.lastLandingSpeed,
        rollBounceCount: player.rollBounceCount,
        moveRollCount: player.moveRollCount,
        rollRestCount: player.rollRestCount,
        crouchCount: player.crouchCount,
        inPlay: isInPlay(state.rules, player),
        divePhase: dive?.phase ?? "idle",
        diveBonked: dive?.bonked ?? false,
        diveBonkSoundId: dive?.bonked
          ? bonkedMaterialSound(state.arena.terrain, player, { x: dive.dirX, y: dive.dirY })
          : "none",
        speed: Math.hypot(player.vx, player.vy),
        terrainHitSpeed: Math.max(player.terrainHitSpeedX, player.terrainHitSpeedY),
        ...diveCounts(state, player.id),
        orbCount: state.collectibles.orbCounts[player.slot] ?? 0,
        healCount: state.combat.healCounts[player.id] ?? 0,
        catchFireCount: state.blobFire.caughtCounts[player.id] ?? 0,
        iceDouseCount: state.blobFire.dousedCounts[player.id] ?? 0,
        ...iceBlockCounts(state, player.id),
      };
    }),
    events: state.combat.events,
    roundPhase: state.round.phase,
    world: soundWorldOf(state),
    bursts,
  };
}

/**
 * A session's sound on the app's audio engine: plays each frame's cues and the round's music
 * (match loop, the final piece in the last 30 s, silence once ended); `newRound` makes the next
 * frame cue the round start. Dispose fades the music out; the engine itself lives on.
 */
export interface MatchSound {
  /** `bursts`: the knockout layer's burst log after this frame's render step (the splats). */
  hear(state: GameState, bursts: readonly SoundBurst[]): void;
  newRound(): void;
  dispose(): void;
}

/** The music for this frame: which track, and how far into it a newly started track begins. */
export interface MatchMusic {
  track: MusicTrackId | null;
  offsetSeconds: number;
}

/** Survival lives left between the standing players at which the final piece starts (D15). */
const SURVIVAL_FINAL_LIVES = 2;

/**
 * Versus: the round clock picks the track (`musicTrackFor`), and the final piece starts in time
 * with the clock, so it lands on the round end. Survival has no clock (bomb-survival-level D15):
 * the final piece starts from its top once the standing players have two lives or fewer left.
 */
export function matchMusicOf(state: GameState): MatchMusic {
  const { round, survival } = state;
  if (!survival) {
    // A duel plays the final piece again: a breath of silence first, so it really starts over.
    const { introSeconds, seconds } = state.tunables.match.tieDuel;
    if (round.duel && round.remainingSeconds > seconds - introSeconds) {
      return { track: null, offsetSeconds: 0 };
    }
    const offsetSeconds = Math.max(0, FINAL_MUSIC_SECONDS - round.remainingSeconds);
    return { track: musicTrackFor(round), offsetSeconds };
  }
  if (round.phase === "ended") return { track: null, offsetSeconds: 0 };
  const joined = state.players.map((player) => player.slot);
  const final = joined.length > 0 && standingLives(survival, joined) <= SURVIVAL_FINAL_LIVES;
  return { track: final ? "final" : "match", offsetSeconds: 0 };
}

export function createMatchSound(engine: AudioEngine): MatchSound {
  let cursor: SoundCursor | null = null;
  return {
    hear: (state, bursts) => {
      const frame = soundSnapshotOf(state, bursts);
      const heard = readSoundCues(cursor, frame);
      cursor = heard.cursor;
      heard.cues.forEach(engine.playCue);
      // Held sounds stop with the round; unrefreshed (paused, closed) they fade by themselves.
      engine.setLoops(state.round.phase === "ended" ? [] : readSoundLoops(frame.world));
      const music = matchMusicOf(state);
      engine.playMusic(music.track, music.offsetSeconds);
    },
    newRound: () => {
      cursor = null;
    },
    dispose: () => {
      engine.playMusic(null);
      engine.setLoops([]);
    },
  };
}
