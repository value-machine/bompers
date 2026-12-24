import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import type { SlotSources } from "@/shared/types/gameInput.types";
import { EMPTY_PLAYER_INPUT, mapPlayerInputs } from "@/shared/utils/gameInputMapping";
import { applyHit, type Hit } from "@/features/combat/api/combatApi";
import { catchFire } from "@/features/blob-fire/api/blobFireApi";
import { chillBlob, isFrozen } from "@/features/ice/api/iceApi";
import type { LevelDefinition } from "@/features/level/api/levelApi";
import {
  createMoveCoach,
  type CoachMemory,
  type MoveHint,
} from "@/features/move-hints/api/moveHintsApi";
import { createGameState, playersInPlay, stepGame } from "@/features/match/services/gameSim";

// The coach against the real sim: what the players do is only their keys.
const level: LevelDefinition = {
  formatVersion: 1,
  meta: { levelId: "t", title: "T" },
  settings: { cellSize: 8, gravity: 1 },
  worldSize: { w: 1200, h: 800 },
  terrain: [
    { shape: { type: "rect", x: 0, y: 720, w: 1200, h: 32 }, materialId: "stone" },
    { shape: { type: "rect", x: 1000, y: 100, w: 100, h: 620 }, materialId: "stone" },
  ],
  spawns: [
    { x: 600, y: 720 },
    { x: 800, y: 720 },
  ],
  drops: [],
  collectibles: [],
  bounds: { x: -100, y: -400, w: 1400, h: 1300 },
};

const KEYBOARDS: SlotSources = [
  { kind: "keyboard", layout: "left" },
  { kind: "keyboard", layout: "right" },
];
const STEP = 1 / 120;
/** The other player headbutts P1. */
const HEADBUTT: Hit = {
  victimSlot: 0,
  attackerSlot: 1,
  kind: "contact",
  source: "dive",
  contactPoint: { x: 0, y: 0 },
  direction: { x: 1, y: 0 },
};

function match(sources: SlotSources = KEYBOARDS, memory: CoachMemory = new Map()) {
  const coach = createMoveCoach(sources, memory);
  let state = createGameState({ level, tunables: DEFAULT_GAME_TUNABLES });
  let hints: MoveHint[] = [];
  /** Plays for `seconds` with the keys held, as the session does: `steps` steps, then a look. */
  const play = (seconds: number, ...codes: string[]): void => playAt(2, seconds, codes);
  const playAt = (steps: number, seconds: number, codes: string[] = []): void => {
    const raw = { heldKeys: new Set(codes), gamepads: [] };
    const inputs = mapPlayerInputs(raw, sources).map((input, slot) =>
      sources[slot]?.kind === "gamepad" ? { ...EMPTY_PLAYER_INPUT, connected: true } : input
    );
    for (let t = 0; t < seconds; t += steps * STEP) {
      for (let i = 0; i < steps; i += 1) stepGame(state, inputs, STEP);
      hints = coach.observe(state, { players: playersInPlay(state), inputs });
    }
  };
  const asked = (slot = 0) => hints.find((hint) => hint.slot === slot);
  const rematch = (...held: string[]): void => {
    state = createGameState({ level, tunables: DEFAULT_GAME_TUNABLES, opensReady: true });
    coach.newRound();
    play(0.1, ...held);
  };
  /** Run, jump, bash up, land, headbutt, land. */
  const learnBasics = (): void => {
    play(0.1, "KeyA");
    play(0.1, "KeyW");
    play(0.1);
    play(0.05, "KeyW");
    play(2);
    play(0.05, "KeyF");
    play(2);
  };
  play(0.1);
  return {
    play,
    playAt,
    asked,
    rematch,
    learnBasics,
    state: () => state,
    player: () => state.players[0]!,
  };
}

describe("move hints: the basics", () => {
  it("should ask for the next basic move with the player's own keys when the last one is done", () => {
    const { play, asked } = match();
    expect(asked()).toMatchObject({ move: "run", keys: ["A", "D"], words: "run" });
    expect(asked(1)).toMatchObject({ move: "run", keys: ["←", "→"] });
    play(0.1, "KeyA");
    expect(asked()).toMatchObject({ move: "jump", keys: ["W"], words: "jump" });
    play(0.1, "KeyW");
    expect(asked()).toMatchObject({ move: "airJump", keys: ["W"], words: "again in the air" });
    play(0.1);
    play(0.05, "KeyW");
    expect(asked()).toMatchObject({ move: "headbutt", keys: ["F"], words: "headbutt" });
    play(2);
    play(0.05, "KeyF");
    expect(asked()).toBeUndefined();
    expect(asked(1)).toMatchObject({ move: "run" });
  });

  it("should notice every move when frames are as slow as the session allows", () => {
    const { playAt, asked } = match();
    const { maxStepsPerFrame } = DEFAULT_GAME_TUNABLES.sim;
    const slow = (seconds: number, ...codes: string[]) => playAt(maxStepsPerFrame, seconds, codes);
    slow(0.1, "KeyA");
    slow(0.1, "KeyW");
    slow(0.1);
    slow(0.05, "KeyW");
    expect(asked()).toMatchObject({ move: "headbutt" });
    slow(2);
    slow(0.05, "KeyF");
    expect(asked()).toBeUndefined();
  });

  it("should name the pad's controls when the player joined with a gamepad", () => {
    expect(match([{ kind: "gamepad", padIndex: 0 }]).asked()).toMatchObject({ keys: ["stick"] });
  });

  it("should stay quiet about learned moves when a rematch or a new match starts", () => {
    const memory: CoachMemory = new Map();
    const first = match(KEYBOARDS, memory);
    first.learnBasics();
    first.rematch();
    expect(first.asked()).toBeUndefined();
    expect(match(KEYBOARDS, memory).asked()).toBeUndefined();
  });

  it("should still ask for the jump when only a held menu press made the blob hop", () => {
    const { rematch, play, asked, player } = match();
    rematch("KeyW");
    expect(player().jumpCount).toBe(1);
    play(1);
    play(0.1, "KeyA");
    expect(asked()).toMatchObject({ move: "jump" });
    play(0.1, "KeyW");
    expect(asked()).toMatchObject({ move: "airJump" });
  });

  it("should teach again when the device sat out a match", () => {
    const memory: CoachMemory = new Map();
    match(KEYBOARDS, memory).learnBasics();
    match([null, { kind: "keyboard", layout: "right" }], memory);
    expect(match(KEYBOARDS, memory).asked()).toMatchObject({ move: "run" });
  });
});

describe("move hints: moves that are useful now and then", () => {
  it("should ask for the wall jump only when the blob is in the air against a wall", () => {
    const { play, asked, player, learnBasics } = match();
    learnBasics();
    Object.assign(player(), { x: 1000 - player().width / 2 - 2, y: 400, vx: 0, vy: 0 });
    play(0.1, "KeyD");
    expect(asked()).toMatchObject({ move: "wallJump", keys: ["W"], words: "jump off the wall" });
    play(0.05, "KeyD", "KeyW");
    expect(player().wallJumpCount).toBe(1);
    expect(asked()).toBeUndefined();
  });

  it("should ask for the crouch when the blob was just hurt, until it crouches", () => {
    const { play, asked, state, learnBasics } = match();
    learnBasics();
    const { players, combat, tunables, timeSeconds } = state();
    applyHit({ players, combat, tunables, timeSeconds }, HEADBUTT);
    play(0.1);
    expect(asked()).toMatchObject({ move: "crouch", keys: ["S"] });
    play(0.1, "KeyS");
    expect(asked()).toBeUndefined();
  });

  it("should ask for the crouch when the blob is on fire", () => {
    const { play, asked, state, player, learnBasics } = match();
    learnBasics();
    catchFire(state().blobFire, player(), { now: state().timeSeconds, fromX: 0, bySlot: 1 });
    play(0.1);
    expect(asked()).toMatchObject({ move: "crouch" });
  });

  it("should not bring up an old hit when the blob comes back from a knockout", () => {
    const { play, asked, state, player, learnBasics } = match();
    learnBasics();
    const { players, combat, tunables, timeSeconds } = state();
    applyHit({ players, combat, tunables, timeSeconds }, HEADBUTT);
    play(0.1);
    player().y = 5000;
    play(DEFAULT_GAME_TUNABLES.match.respawnDelaySeconds + 0.1);
    expect(playersInPlay(state())).toContain(player());
    expect(asked()).toBeUndefined();
  });

  it("should ask for the rocket jump with a launcher in hand, until the blast throws the blob up", () => {
    const { play, asked, state, learnBasics } = match();
    learnBasics();
    state().combat.fighters.get("p0")!.weapon = { itemId: "rocket-launcher", ammo: 6 };
    play(0.1);
    expect(asked()).toMatchObject({ move: "rocketJump", keys: ["S", "F"] });
    play(0.1, "KeyS");
    play(0.1, "KeyS", "KeyF");
    expect(asked()).toBeUndefined();
    play(3);
    expect(asked()).toBeUndefined();
  });

  it("should stop asking for a special move when its bubble was up for eight seconds", () => {
    const { play, asked, state, learnBasics } = match();
    learnBasics();
    state().combat.fighters.get("p0")!.weapon = { itemId: "rocket-launcher", ammo: 6 };
    play(7.5);
    expect(asked()).toMatchObject({ move: "rocketJump" });
    play(1);
    expect(asked()).toBeUndefined();
  });
});

describe("move hints: when a bubble would be wrong", () => {
  it("should not ask for the headbutt when the blob holds a weapon", () => {
    const { play, asked, state } = match();
    play(0.1, "KeyA");
    play(0.1, "KeyW");
    play(0.1);
    play(0.05, "KeyW");
    state().combat.fighters.get("p0")!.weapon = { itemId: "homing-launcher", ammo: 3 };
    play(2);
    expect(asked()).toBeUndefined();
    state().combat.fighters.get("p0")!.weapon = null;
    play(0.1);
    expect(asked()).toMatchObject({ move: "headbutt" });
  });

  // Crouching helps against bashes, karts and rockets; not against sky bombs or fire damage.
  const crouchAskedAfter = (...hits: Partial<Hit>[]) => {
    const { play, asked, state, learnBasics } = match();
    learnBasics();
    for (const hit of hits) {
      const { players, combat, tunables, timeSeconds } = state();
      applyHit({ players, combat, tunables, timeSeconds }, { ...HEADBUTT, ...hit });
      play(0.1);
    }
    return asked()?.move === "crouch";
  };
  const SKY_BOMB: Partial<Hit> = {
    attackerSlot: null,
    kind: "blast",
    source: "bomb",
    ignoresCrouch: true,
  };

  it.each<[string, Partial<Hit>, boolean]>([
    ["headbutt", {}, true],
    ["kart", { source: "kart" }, true],
    ["rocket", { kind: "blast", source: "rocket" }, true],
    ["sky bomb", SKY_BOMB, false],
    ["burn", { kind: "burn", source: "fire" }, false],
  ])(
    "should ask for the crouch after a %s only when crouching helps against it",
    (_, hit, asks) => {
      expect(crouchAskedAfter(hit)).toBe(asks);
    }
  );

  it("should drop the crouch bubble when a sky bomb hits after a headbutt", () => {
    expect(crouchAskedAfter({}, SKY_BOMB)).toBe(false);
  });

  it("should show nothing when the blob is out", () => {
    const { play, asked, player } = match();
    player().y = 5000;
    play(0.1);
    expect(asked()).toBeUndefined();
    expect(asked(1)).toBeDefined();
  });

  it("should show nothing when the blob is frozen", () => {
    const { play, asked, player, state } = match();
    const { ice, tunables, timeSeconds: now, arena } = state();
    for (let i = 0; i < 60; i += 1)
      chillBlob(ice, player(), { bySlot: 1, now, dt: 1 / 60, tunables, terrain: arena.terrain });
    expect(isFrozen(ice, player())).toBe(true);
    play(0.1);
    expect(asked()).toBeUndefined();
  });

  it("should show nothing when the round is over", () => {
    const { play, asked, state } = match();
    // Somebody leads: a tie would go on as a duel.
    state().rules.scores[0] = 2;
    state().round.remainingSeconds = 0.01;
    play(0.1);
    expect(state().round.phase).toBe("ended");
    expect(asked(1)).toBeUndefined();
  });
});
