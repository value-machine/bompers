import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import type { PlayerInput } from "@/shared/types/gameInput.types";
import type { WeaponItemId } from "@/shared/types/weaponItems.types";
import { EMPTY_PLAYER_INPUT } from "@/shared/utils/gameInputMapping";
import { clearCrater } from "@/features/arena/api/arenaApi";
import { catchFire, isBurning } from "@/features/blob-fire/api/blobFireApi";
import type { LevelDefinition } from "@/features/level/api/levelApi";
import { createGameState, stepGame, type GameState } from "@/features/match/api/matchApi";
import { botInput, createBotMemory, type BotMemory } from "@/features/bots/api/botsApi";

// The match runs the round here because the brain only makes sense in it; the brain itself never
// imports match. Floor at y = 320 from x 100 to 1100, nothing under it: walking off is lethal.
const level: LevelDefinition = {
  formatVersion: 1,
  meta: { levelId: "bots", title: "Bots" },
  settings: { cellSize: 8, gravity: 1 },
  worldSize: { w: 1200, h: 600 },
  terrain: [{ shape: { type: "rect", x: 100, y: 320, w: 1000, h: 32 }, materialId: "earth" }],
  spawns: [
    { x: 300, y: 320 },
    { x: 900, y: 320 },
  ],
  drops: [],
  collectibles: [],
  bounds: { x: 0, y: -200, w: 1200, h: 800 },
};
const dt = 1 / 120;
const idle: PlayerInput = { ...EMPTY_PLAYER_INPUT, connected: true };

interface Game {
  state: GameState;
  memory: BotMemory;
  inputs: PlayerInput[];
  /** Plays on: the bot in slot 0, `other` in slot 1; stops early when `until` holds. */
  play: (seconds: number, until?: () => boolean) => void;
  blob: (slot: number) => GameState["players"][number];
  arm: (itemId: WeaponItemId) => void;
}

function newGame({ skill = 0.7, seed = 1, other = true, survival = false } = {}): Game {
  const rules: LevelDefinition = survival
    ? { ...level, settings: { ...level.settings, roundRule: "survival" } }
    : level;
  const state = createGameState({ level: rules, tunables: DEFAULT_GAME_TUNABLES });
  const game: Game = {
    state,
    memory: createBotMemory({ skill, seed }),
    inputs: [],
    blob: (slot) => state.players.find((player) => player.slot === slot)!,
    arm: (itemId) => {
      state.combat.fighters.get("p0")!.weapon = { itemId, ammo: 3 };
    },
    play: (seconds, until) => {
      for (let t = 0; t < seconds && !until?.(); t += dt) {
        const turn = botInput(state, 0, game.memory);
        game.memory = turn.memory;
        game.inputs.push(turn.input);
        stepGame(state, other ? [turn.input, idle] : [turn.input], dt);
      }
    },
  };
  for (let i = 0; i < 20; i += 1) stepGame(state, other ? [idle, idle] : [idle], dt);
  return game;
}

const falls = (state: GameState): number => Math.abs(Math.min(0, state.rules.scores[0] ?? 0));

/** A crate lying at `x`: something for the bot to want. */
const dropCrate = (state: GameState, x: number): void => {
  state.collectibles.crates.list.push({
    id: 99,
    itemId: "torch",
    x,
    y: 320,
    down: { x: 0, y: 1, strength: 1400 },
    vy: 0,
    grounded: true,
    ageSeconds: 1,
    groundedSeconds: 1,
  });
};

describe("bot input", () => {
  it("should change neither the round nor its memory when it decides", () => {
    const { state, memory } = newGame();
    state.timeSeconds = 5;
    const before = structuredClone({ state, memory });
    const first = botInput(state, 0, memory);
    expect(structuredClone({ state, memory })).toEqual(before);
    expect(botInput(state, 0, memory)).toEqual(first);
  });

  it("should stay connected when its blob is not in the round yet", () => {
    const state = createGameState({ level, tunables: DEFAULT_GAME_TUNABLES });
    const { input } = botInput(state, 0, createBotMemory({ skill: 1, seed: 1 }));
    expect(input).toEqual(idle);
  });

  it("should fetch a weapon crate when it is unarmed", () => {
    const game = newGame({ other: false });
    dropCrate(game.state, 700);
    game.play(4, () => game.state.combat.fighters.get("p0")!.weapon !== null);
    expect(game.state.combat.fighters.get("p0")!.weapon?.itemId).toBe("torch");
  });

  it("should never walk off when what it wants lies past the edge", () => {
    const game = newGame({ other: false });
    dropCrate(game.state, 1180);
    game.play(20);
    expect(falls(game.state)).toBe(0);
    expect(game.blob(0).y).toBeLessThanOrEqual(321);
  });

  it("should jump over a hole when the ground on its way is destroyed", () => {
    const game = newGame({ other: false });
    for (const y of [325, 345]) {
      clearCrater(game.state.arena.terrain, { x: 550, y, reach: 60, shape: "round" });
    }
    dropCrate(game.state, 800);
    game.play(8, () => game.state.combat.fighters.get("p0")!.weapon !== null);
    expect(game.state.combat.fighters.get("p0")!.weapon?.itemId).toBe("torch");
    expect(falls(game.state)).toBe(0);
  });

  it("should not react to a rival before its reaction time has passed", () => {
    const game = newGame({ skill: 0 });
    game.blob(1).x = game.blob(0).x + 100;
    game.play(game.memory.profile.reactionSeconds - 2 * dt);
    expect(game.inputs.every((input) => !input.fire && input.aimX === 0)).toBe(true);
    game.play(0.1);
    expect(game.inputs.some((input) => input.aimX !== 0)).toBe(true);
  });

  it("should headbutt a rival when it is unarmed", () => {
    const game = newGame();
    game.blob(1).x = 500;
    const victim = game.state.combat.fighters.get("p1")!;
    game.play(6, () => victim.health < 4);
    expect(victim.health).toBeLessThan(4);
  });

  it("should not headbutt a rival when the flight would carry it off the edge", () => {
    const game = newGame({ skill: 1 });
    game.blob(0).x = 930;
    game.play(10, () => {
      // The rival hangs past the edge, always in reach of a headbutt.
      Object.assign(game.blob(1), { x: 1140, y: 320, vx: 0, vy: 0 });
      return false;
    });
    expect(falls(game.state)).toBe(0);
  });

  it("should let go of fire between two shots when it holds a rocket launcher", () => {
    const game = newGame();
    game.arm("rocket-launcher");
    game.blob(1).x = 550;
    game.play(4, () => game.state.combat.fighters.get("p0")!.weapon === null);
    expect(game.state.combat.fighters.get("p0")!.weapon).toBeNull();
    const held = game.inputs.some((input, i) => input.fire && game.inputs[i + 1]?.fire);
    expect(held).toBe(false);
  });

  it("should walk up close before it sprays when it holds the torch", () => {
    const game = newGame();
    game.arm("torch");
    game.play(6, () => game.inputs[game.inputs.length - 1]?.fire === true);
    const gap = Math.abs(game.blob(1).x - game.blob(0).x);
    expect(gap).toBeLessThan(DEFAULT_GAME_TUNABLES.combat.torch.length + 40);
    expect(gap).toBeGreaterThan(0);
  });

  it("should blow its flames off with a headbutt when it burns", () => {
    const game = newGame({ other: false });
    const { state } = game;
    catchFire(state.blobFire, game.blob(0), { now: state.timeSeconds, fromX: 0, bySlot: null });
    game.play(0.9, () => !isBurning(state.blobFire, game.blob(0)));
    expect(isBurning(state.blobFire, game.blob(0))).toBe(false);
    expect(state.combat.fighters.get("p0")!.health).toBe(4);
  });

  it("should step out from under a bomb when one falls on it", () => {
    const game = newGame({ survival: true, other: false });
    const { state } = game;
    state.bombs!.list.push({ id: 99, x: game.blob(0).x, y: -100, vy: 300, spawnedAt: 0 });
    game.play(1.5, () => state.bombs!.detonationCount > 0);
    expect(state.bombs!.detonationCount).toBe(1);
    game.play(0.1);
    expect(state.combat.fighters.get("p0")!.health).toBe(DEFAULT_GAME_TUNABLES.combat.maxHealth);
  });
});

describe("bot headbutts near an edge", () => {
  it("should not headbutt up at a falling rival when the aim help would bend it off the edge", () => {
    const game = newGame({ skill: 1 });
    let isAsked = false;
    game.play(6, () => {
      // Always just inside the right edge, the rival above it and falling fast past the edge.
      Object.assign(game.blob(0), { x: 1070, vx: 0 });
      Object.assign(game.blob(1), { x: 1110, y: 130, vx: 0, vy: 420 });
      isAsked ||= game.inputs.some((input) => input.aimY < -0.9);
      return game.state.dive.motions["p0"]?.phase === "windup";
    });
    expect(isAsked).toBe(true);
    expect(game.state.dive.motions["p0"]?.phase ?? "idle").toBe("idle");
  });

  it("should let go of jump when its headbutt is under way", () => {
    const game = newGame({ other: false });
    // Armed, it headbutts with the jump button, and here it is about to hold jump for long.
    game.arm("torch");
    const { state } = game;
    game.play(0.3);
    Object.assign(game.blob(0), { y: 200, vy: 0, grounded: false, coyoteTimer: 0 });
    state.dive.motions["p0"] = {
      ...state.dive.motions["p0"]!,
      phase: "travel",
      phaseSeconds: 0,
      phaseDuration: 0.25,
      trigger: "jump",
      dirX: 1,
      dirY: 0,
      launchSpeed: 900,
    };
    const jumpUntil = state.timeSeconds + 1;
    const memory = { ...game.memory, move: { ...game.memory.move, jumpUntil } };
    expect(botInput(state, 0, memory).input.jump).toBe(false);
  });
});

describe("a bot and a stream", () => {
  it("should ride the stream to an orb on the far island and get off there", () => {
    const island = (x: number) => ({
      shape: { type: "rect" as const, x, y: 420, w: 220, h: 32 },
      materialId: "stone",
    });
    const river = {
      points: Array.from({ length: 81 }, (_, i) => ({ x: 60 + i * 13.5, y: 315 })),
      closed: false,
      width: 90,
      speed: 1,
      colorId: "milk",
    };
    const crossing: LevelDefinition = {
      ...level,
      terrain: [island(0), island(980)],
      streams: [river],
      spawns: [{ x: 110, y: 420 }],
      collectibles: [{ at: { x: 1120, y: 396 }, itemId: "point-orb" }],
    };
    const state = createGameState({ level: crossing, tunables: DEFAULT_GAME_TUNABLES });
    let memory = createBotMemory({ skill: 0.7, seed: 3 });
    let rode = false;
    for (let t = 0; t < 25 && !state.collectibles.orbCounts[0]; t += dt) {
      const turn = botInput(state, 0, memory);
      memory = turn.memory;
      stepGame(state, [turn.input], dt);
      rode ||= (state.players[0]?.stream?.grip ?? 0) > 0;
    }
    expect(rode).toBe(true);
    expect(state.collectibles.orbCounts[0]).toBeGreaterThan(0);
  });
});
