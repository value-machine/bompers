import type { GameTunables } from "@/shared/types/gameTunables.types";
import type { Rect } from "@/shared/types/gameGeometry.types";
import { fallStep, tickDropTimer } from "@/shared/utils/dropMotion";
import { isInDrain } from "@/shared/utils/localDown";
import { nextRandom } from "@/shared/utils/seededRandom";
import { squareAround } from "@/shared/utils/shapeGeometry";
import { rectHitsSolid, type TerrainGrid } from "@/features/arena/api/arenaApi";
import { firstToucher } from "@/features/collectibles/api/collectiblesApi";
import type { PlayerState } from "@/features/player/api/playerApi";
import type { Bomb, BombsState, BombWave, Detonation } from "@/features/bombs/types/bombs.types";

/**
 * Falling bombs (bomb-survival-level D5, D6, D11): in waves, bombs drop from above the level
 * bounds at x positions from a seeded generator (deterministic, combat D6), fall toward
 * the down of the place they are at (`fallStep`) and go off when they touch terrain or a blob; the match turns each detonation into
 * combat's blast. Each wave drops faster; a calm follows every wave. Numbers: the `bombs` tunables.
 */
type BombTunables = GameTunables["bombs"];

/** An empty bomb sky before the first wave; `seed` fixes the drop positions (the match mixes the level id and the round). */
export const createBombsState = (seed: number): BombsState => ({
  list: [],
  nextId: 1,
  dropTimer: 0,
  rngState: seed >>> 0,
  wave: { number: 0, calm: true, startedAt: null },
  detonationCount: 0,
});

/** The wave at sim time `seconds`: wave n starts at `firstWaveDelay + (n − 1) × (wave + calm)`. */
export function bombWave(seconds: number, bombs: BombTunables): BombWave {
  const since = seconds - bombs.firstWaveDelaySeconds;
  if (since < 0) return { number: 0, calm: true, startedAt: null };
  const cycle = bombs.waveSeconds + bombs.calmSeconds;
  const index = Math.floor(since / cycle);
  const startedAt = bombs.firstWaveDelaySeconds + index * cycle;
  return { number: index + 1, calm: since - index * cycle >= bombs.waveSeconds, startedAt };
}

/** Seconds between drops in wave `number` (1-based), down to the floor. */
export const dropIntervalFor = (number: number, bombs: BombTunables): number =>
  Math.max(
    bombs.minIntervalSeconds,
    bombs.firstIntervalSeconds - (number - 1) * bombs.intervalStepSeconds
  );

/** What one step of the bombs reads; it mutates only `bombs`. */
export interface StepBombsArgs {
  bombs: BombsState;
  /** The level's in-bounds area: bombs appear above its top, across its width. */
  bounds: Rect;
  /** Leaving it (below) removes a bomb. */
  killZone: Rect;
  terrain: TerrainGrid;
  /** Players in play (never an out or waiting body). */
  players: readonly PlayerState[];
  tunables: GameTunables;
  timeSeconds: number;
  dt: number;
}

function spawnBomb(args: StepBombsArgs): void {
  const { bombs: state, bounds, tunables } = args;
  const roll = nextRandom(state.rngState);
  state.rngState = roll.state;
  const margin = tunables.bombs.size;
  state.list.push({
    id: state.nextId,
    x: bounds.x + margin + roll.value * Math.max(0, bounds.w - margin * 2),
    y: bounds.y - tunables.bombs.spawnHeightAbove,
    vy: 0,
    spawnedAt: args.timeSeconds,
  });
  state.nextId += 1;
}

/** Advances the wave clock; a new wave drops its first bomb at once. */
function stepWaveClock(args: StepBombsArgs): void {
  const { bombs: state, tunables } = args;
  const wave = bombWave(args.timeSeconds + args.dt, tunables.bombs);
  if (wave.number !== state.wave.number) state.dropTimer = 0;
  state.wave = wave;
}

function stepDrops(args: StepBombsArgs): void {
  const { bombs: state, tunables } = args;
  if (state.wave.calm) return;
  const schedule = {
    intervalSeconds: dropIntervalFor(state.wave.number, tunables.bombs),
    maxActive: tunables.bombs.maxActive,
  };
  const tick = tickDropTimer(state.dropTimer, { schedule, active: state.list.length, dt: args.dt });
  state.dropTimer = tick.timer;
  if (tick.due) spawnBomb(args);
}

const touches = (args: StepBombsArgs, box: Rect): boolean =>
  rectHitsSolid(args.terrain, box) || firstToucher(box, args.players) !== undefined;

const isBelow = (bomb: Bomb, zone: Rect): boolean => bomb.y > zone.y + zone.h;

/**
 * Moves every bomb one step. A bomb whose next position touches terrain or a blob goes off where
 * it is, up to `maxDetonationsPerStep` (the rest hold still and go off next step).
 */
function stepFalls(args: StepBombsArgs): Detonation[] {
  const { bombs: state, tunables, dt } = args;
  const detonations: Detonation[] = [];
  const kept: Bomb[] = [];
  for (const bomb of state.list) {
    const { speed, move } = fallStep(bomb, bomb.vy, { world: tunables.world, dt, sinks: true });
    const next = { x: bomb.x + move.x, y: bomb.y + move.y };
    if (!touches(args, squareAround(next, tunables.bombs.size))) {
      Object.assign(bomb, { vy: speed, ...next });
      if (!isBelow(bomb, args.killZone) && !isInDrain(tunables.world, bomb)) kept.push(bomb);
    } else if (detonations.length < tunables.bombs.maxDetonationsPerStep) {
      detonations.push({ at: { x: bomb.x, y: bomb.y }, kind: "plain" });
    } else {
      kept.push(bomb);
    }
  }
  state.list = kept;
  state.detonationCount += detonations.length;
  return detonations;
}

/** One step of the falling bombs; returns the bombs that went off (the match blasts them). */
export function stepBombs(args: StepBombsArgs): Detonation[] {
  stepWaveClock(args);
  stepDrops(args);
  return stepFalls(args);
}
