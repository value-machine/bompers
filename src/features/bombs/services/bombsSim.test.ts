import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import { buildTerrainFromLevel } from "@/features/arena/api/arenaApi";
import type { LevelDefinition } from "@/features/level/api/levelApi";
import { createPlayer } from "@/features/player/api/playerApi";
import {
  bombWave,
  createBombsState,
  dropIntervalFor,
  stepBombs,
  type StepBombsArgs,
} from "@/features/bombs/services/bombsSim";
import type { BombsState, Detonation } from "@/features/bombs/types/bombs.types";

// Cell size 8. Stone floor top y = 320 (x 0–800); bounds top y = 0.
const level: LevelDefinition = {
  formatVersion: 1,
  meta: { levelId: "bombs", title: "Bombs" },
  settings: { cellSize: 8, gravity: 1 },
  worldSize: { w: 800, h: 400 },
  terrain: [{ shape: { type: "rect", x: 0, y: 320, w: 800, h: 32 }, materialId: "stone" }],
  spawns: [],
  drops: [],
  collectibles: [],
  bounds: { x: 0, y: 0, w: 800, h: 400 },
};
const B = DEFAULT_GAME_TUNABLES.bombs;
const dt = 1 / 120;
const terrain = buildTerrainFromLevel(level);

/** Runs the bombs for `seconds` from `from`; returns every detonation. */
function run(state: BombsState, opts: { from?: number; seconds: number } & Partial<StepBombsArgs>) {
  const all: Detonation[] = [];
  const start = opts.from ?? 0;
  for (let t = start; t < start + opts.seconds; t += dt) {
    all.push(
      ...stepBombs({
        bombs: state,
        bounds: level.bounds,
        killZone: { x: -400, y: -800, w: 1600, h: 1200 },
        terrain,
        players: [],
        tunables: DEFAULT_GAME_TUNABLES,
        timeSeconds: t,
        dt,
        ...opts,
      })
    );
  }
  return all;
}

describe("bombsSim", () => {
  it("should run waves with a calm after each when the clock passes the wave times", () => {
    const cycle = B.waveSeconds + B.calmSeconds;
    expect(bombWave(B.firstWaveDelaySeconds - 0.1, B)).toMatchObject({ number: 0, calm: true });
    expect(bombWave(B.firstWaveDelaySeconds + 1, B)).toMatchObject({ number: 1, calm: false });
    expect(bombWave(B.firstWaveDelaySeconds + B.waveSeconds + 1, B)).toMatchObject({
      number: 1,
      calm: true,
    });
    expect(bombWave(B.firstWaveDelaySeconds + cycle + 1, B)).toMatchObject({
      number: 2,
      calm: false,
    });
  });

  it("should drop faster each wave down to the floor when waves go by", () => {
    expect(dropIntervalFor(2, B)).toBeLessThan(dropIntervalFor(1, B));
    expect(dropIntervalFor(100, B)).toBe(B.minIntervalSeconds);
  });

  it("should drop no bomb when the clock is before the first wave", () => {
    const state = createBombsState(1);
    run(state, { seconds: B.firstWaveDelaySeconds - 0.1 });
    expect(state.list).toHaveLength(0);
  });

  it("should drop the same pattern for one seed and another for a different seed", () => {
    const xsFor = (seed: number) => {
      const state = createBombsState(seed);
      run(state, { seconds: B.firstWaveDelaySeconds + 3 });
      return state.list.map((bomb) => bomb.x);
    };
    expect(xsFor(42).length).toBeGreaterThan(0);
    expect(xsFor(42)).toEqual(xsFor(42));
    expect(xsFor(43)).not.toEqual(xsFor(42));
  });

  it("should go off just above the floor when a bomb falls onto terrain", () => {
    const state = createBombsState(7);
    const all = run(state, { seconds: B.firstWaveDelaySeconds + 3 });
    expect(all.length).toBeGreaterThan(0);
    // It goes off where it was the step before its box would enter the floor (top y 320).
    const restY = 320 - B.size / 2;
    const oneStep = DEFAULT_GAME_TUNABLES.world.maxFallSpeed * dt;
    for (const detonation of all) {
      expect(detonation.at.y).toBeLessThanOrEqual(restY);
      expect(detonation.at.y).toBeGreaterThan(restY - oneStep - 1);
    }
    expect(state.detonationCount).toBe(all.length);
  });

  it("should stop dropping when the max active number of bombs is falling", () => {
    // No gravity: the bombs hang where they appear, so only the cap limits the count.
    const tunables = {
      ...DEFAULT_GAME_TUNABLES,
      world: { ...DEFAULT_GAME_TUNABLES.world, gravity: 0 },
    };
    const state = createBombsState(5);
    run(state, { seconds: B.firstWaveDelaySeconds + 25, tunables });
    expect(state.list).toHaveLength(B.maxActive);
  });

  it("should go off on a blob when a bomb falls onto a player", () => {
    const state = createBombsState(7);
    run(state, { seconds: B.firstWaveDelaySeconds + 0.01 });
    const bomb = state.list[0]!;
    const player = createPlayer(0, { x: bomb.x, y: 100 }, DEFAULT_GAME_TUNABLES);
    const all = run(state, { from: B.firstWaveDelaySeconds, seconds: 1, players: [player] });
    expect(all[0]?.at.y).toBeLessThan(100);
  });

  it("should hold bombs over the per-step cap and set them off on later steps", () => {
    const state = createBombsState(3);
    for (let i = 0; i < 6; i += 1) {
      // Resting on the floor (top y 320): the box bottom is already in it.
      state.list.push({ id: 100 + i, x: 100 + i * 60, y: 312, vy: 0, spawnedAt: 0 });
    }
    const first = run(state, { seconds: dt / 2 });
    expect(first).toHaveLength(B.maxDetonationsPerStep);
    expect(state.list).toHaveLength(6 - B.maxDetonationsPerStep);
    const next = run(state, { seconds: dt / 2 });
    expect(next).toHaveLength(6 - B.maxDetonationsPerStep);
  });

  it("should remove a bomb when it falls below the kill zone", () => {
    const state = createBombsState(3);
    state.list.push({ id: 1, x: 100, y: 500, vy: 0, spawnedAt: 0 });
    run(state, { seconds: dt / 2, killZone: { x: -400, y: -800, w: 1600, h: 1300 } });
    expect(state.list).toHaveLength(0);
  });
});
