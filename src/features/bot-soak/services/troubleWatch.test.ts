import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import type { PlayerInput } from "@/shared/types/gameInput.types";
import { EMPTY_PLAYER_INPUT } from "@/shared/utils/gameInputMapping";
import type { LevelDefinition } from "@/features/level/api/levelApi";
import { createGameState, stepGame, type GameState } from "@/features/match/api/matchApi";
import {
  STUCK_SECONDS,
  createStuckWatch,
  findNotFinite,
} from "@/features/bot-soak/services/troubleWatch";

const level: LevelDefinition = {
  formatVersion: 1,
  meta: { levelId: "watch", title: "Watch" },
  settings: { cellSize: 8, gravity: 1 },
  worldSize: { w: 800, h: 400 },
  terrain: [{ shape: { type: "rect", x: 0, y: 320, w: 800, h: 32 }, materialId: "stone" }],
  spawns: [{ x: 400, y: 320 }],
  drops: [],
  collectibles: [],
  bounds: { x: 0, y: -400, w: 800, h: 800 },
};
const dt = 1 / 120;
const push: PlayerInput = { ...EMPTY_PLAYER_INPUT, connected: true, moveX: 1 };

const newGame = (): GameState => {
  const state = createGameState({ level, tunables: DEFAULT_GAME_TUNABLES });
  stepGame(state, [{ ...push, moveX: 0 }], dt);
  return state;
};

/** Watches a blob that is put where `place` says while it pushes its stick. */
const watchFor = (
  state: GameState,
  seconds: number,
  { input, speed }: { input: PlayerInput; speed: number }
) => {
  const watch = createStuckWatch();
  const found = [];
  for (let t = 0; t < seconds; t += dt) {
    Object.assign(state.players[0]!, { x: 400, vx: speed });
    found.push(...watch(state, [input], dt));
  }
  return found;
};

describe("trouble watch", () => {
  it("should report a blob once as stuck when it pushes for long and hardly moves", () => {
    const found = watchFor(newGame(), STUCK_SECONDS * 2, { input: push, speed: 0 });
    expect(found.map(({ kind, slot }) => ({ kind, slot }))).toEqual([{ kind: "stuck", slot: 0 }]);
  });

  it("should still report a blob as stuck when it arrived there at speed", () => {
    const state = newGame();
    const watch = createStuckWatch();
    const found = [];
    for (let i = 0; i < (STUCK_SECONDS + 1) / dt; i += 1) {
      Object.assign(state.players[0]!, { x: 400, vx: i < 30 ? 340 : 0 });
      found.push(...watch(state, [push], dt));
    }
    expect(found.map(({ kind }) => kind)).toEqual(["stuck"]);
  });

  it("should report a blob as lost when it moves fast but stays in the same place", () => {
    const found = watchFor(newGame(), STUCK_SECONDS * 2, { input: push, speed: 340 });
    expect(found.map(({ kind }) => kind)).toEqual(["lost"]);
  });

  it("should report nothing when a blob rests without pressing anything", () => {
    const input = { ...push, moveX: 0 };
    expect(watchFor(newGame(), STUCK_SECONDS * 2, { input, speed: 0 })).toEqual([]);
  });

  it("should report nothing when the blob waits to respawn", () => {
    const state = newGame();
    state.rules.respawnAt.set(state.players[0]!.id, Infinity);
    expect(watchFor(state, STUCK_SECONDS * 2, { input: push, speed: 0 })).toEqual([]);
  });

  it("should name the body when a position is not a number", () => {
    const state = newGame();
    expect(findNotFinite(state)).toBeNull();
    state.players[0]!.y = NaN;
    expect(findNotFinite(state)).toMatchObject({ kind: "not-finite", slot: 0 });
  });
});
