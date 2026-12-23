import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import type { PlayerInput } from "@/shared/types/gameInput.types";
import { EMPTY_PLAYER_INPUT } from "@/shared/utils/gameInputMapping";
import { applyHit, type Hit } from "@/features/combat/api/combatApi";
import { chillBlob } from "@/features/ice/api/iceApi";
import type { LevelDefinition } from "@/features/level/api/levelApi";
import { createGameState, stepGame, type GameState } from "@/features/match/api/matchApi";
import { createRoundRecorder } from "@/features/bot-soak/services/roundRecorder";

const level: LevelDefinition = {
  formatVersion: 1,
  meta: { levelId: "recorder", title: "Recorder" },
  settings: { cellSize: 8, gravity: 1 },
  worldSize: { w: 1200, h: 400 },
  terrain: [{ shape: { type: "rect", x: 0, y: 320, w: 1200, h: 32 }, materialId: "stone" }],
  spawns: [
    { x: 200, y: 320 },
    { x: 900, y: 320 },
  ],
  drops: [],
  collectibles: [],
  bounds: { x: 0, y: -400, w: 1200, h: 800 },
};
const dt = 1 / 120;
const { combat } = DEFAULT_GAME_TUNABLES;
/** Missiles as fast as rockets, so either reaches a blob beside it in the step it is fired. */
const tunables = {
  ...DEFAULT_GAME_TUNABLES,
  combat: { ...combat, homing: { ...combat.homing, speed: combat.rocket.speed } },
};
const idle: PlayerInput = { ...EMPTY_PLAYER_INPUT, connected: true };
const shootRight: PlayerInput = { ...idle, aimX: 1, fire: true };

/** A two-player round being recorded; `act` runs in the middle of a step, like a system would. */
function recorded() {
  const state = createGameState({ level, tunables });
  const recorder = createRoundRecorder();
  const step = (inputs = [idle, idle], act?: (state: GameState) => void): void => {
    recorder.beforeStep(state);
    act?.(state);
    stepGame(state, inputs, dt);
    recorder.afterStep(state);
  };
  for (let i = 0; i < 5; i += 1) step();
  const fighter = (slot: number) => state.combat.fighters.get(`p${slot}`)!;
  return { state, step, fighter, tallies: recorder.tallies };
}

const hitOn = (state: GameState, hit: Partial<Hit>): void => {
  const world = {
    combat: state.combat,
    players: state.players,
    tunables: state.tunables,
    timeSeconds: state.timeSeconds,
  };
  applyHit(world, {
    victimSlot: 1,
    attackerSlot: 0,
    kind: "contact",
    source: "dive",
    contactPoint: { x: 0, y: 0 },
    direction: { x: 1, y: 0 },
    ...hit,
  });
};

describe("round recorder", () => {
  it("should credit the right launcher when a rocket explodes in the step it is fired", () => {
    const { state, step, fighter, tallies } = recorded();
    state.players[1]!.x = state.players[0]!.x + 30;
    fighter(0).weapon = { itemId: "homing-launcher", ammo: 3 };
    step([shootRight, idle]);
    expect(state.combat.rockets).toHaveLength(0);
    expect(tallies.attacks["homing-launcher"]).toMatchObject({ hits: 1, damage: 1 });
    expect(tallies.attacks["rocket-launcher"]).toBeUndefined();
  });

  it("should credit each launcher when a rocket and a homing missile explode in one step", () => {
    const { state, step, fighter, tallies } = recorded();
    state.players[1]!.x = state.players[0]!.x + 30;
    fighter(0).weapon = { itemId: "rocket-launcher", ammo: 3 };
    fighter(1).weapon = { itemId: "homing-launcher", ammo: 3 };
    step([shootRight, { ...shootRight, aimX: -1 }]);
    expect(tallies.attacks["rocket-launcher"]?.hits).toBe(1);
    expect(tallies.attacks["homing-launcher"]?.hits).toBe(1);
  });

  it("should count a fall as knocked off when the last hit is recent, also when a bomb hit follows", () => {
    const fallAfter = (last: Partial<Hit> | null) => {
      const { step, tallies } = recorded();
      step(undefined, (state) => hitOn(state, {}));
      if (last) step(undefined, (state) => hitOn(state, last));
      step(undefined, (state) => {
        state.players[1]!.y = 2000;
      });
      return tallies;
    };
    const pushed = fallAfter(null);
    expect(pushed.attacks.headbutt).toMatchObject({ knockedOff: 1, knockouts: 0 });
    expect(pushed.alone.falls).toBe(0);
    const bombed = fallAfter({ attackerSlot: null, source: "bomb", kind: "blast" });
    expect(bombed.attacks.headbutt?.knockedOff).toBe(1);
    expect(bombed.alone.falls).toBe(0);
  });

  it("should count a fall as knocked off by the freeze ray when the blob was frozen", () => {
    const { step, tallies } = recorded();
    step(undefined, ({ ice, players, timeSeconds: now, arena, tunables: t }) => {
      const dt = t.ice.blob.freezeSeconds * 2;
      const { terrain } = arena;
      chillBlob(ice, players[1]!, { bySlot: 0, now, dt, terrain, tunables: t });
    });
    step();
    step(undefined, (game) => {
      game.players[1]!.y = 2000;
    });
    expect(tallies.attacks["freeze-ray"]).toMatchObject({ hits: 0, knockedOff: 1 });
    expect(tallies.alone.falls).toBe(0);
  });

  it("should count a fall as knocked off by the last hit when a crouch blocked that hit", () => {
    const { step, tallies } = recorded();
    step(undefined, (game) => hitOn(game, {}));
    step(undefined, (game) => {
      game.players[1]!.crouching = true;
      hitOn(game, { source: "kart" });
    });
    step(undefined, (game) => {
      game.players[1]!.y = 2000;
    });
    expect(tallies.attacks.kart).toMatchObject({ damage: 0, knockedOff: 1 });
    expect(tallies.attacks.headbutt?.knockedOff).toBe(0);
  });

  it("should count a fall as alone when the last hit is older than the credit window", () => {
    const { state, step, tallies } = recorded();
    step(undefined, (game) => hitOn(game, {}));
    state.timeSeconds += state.tunables.combat.killCreditSeconds + 1;
    step(undefined, (game) => {
      game.players[1]!.y = 2000;
    });
    expect(tallies.attacks.headbutt?.knockedOff).toBe(0);
    expect(tallies.alone.falls).toBe(1);
  });

  it("should give the shatter's extra chunk to the freeze ray and count only health really lost", () => {
    const { step, fighter, tallies } = recorded();
    const shatter = (state: GameState) => {
      state.combat.bonusDamage.set(1, state.tunables.ice.blob.shatterDamage);
      hitOn(state, {});
    };
    step(undefined, shatter);
    expect(tallies.attacks.headbutt?.damage).toBe(1);
    expect(tallies.attacks["freeze-ray"]?.damage).toBe(1);
    fighter(1).health = 1;
    step(undefined, shatter);
    expect(tallies.attacks.headbutt?.damage).toBe(1);
    expect(tallies.attacks["freeze-ray"]?.damage).toBe(2);
    expect(tallies.attacks.headbutt?.knockouts).toBe(1);
  });

  it("should keep burning ground apart from the torch when nobody gets credit for the fire", () => {
    const { step, tallies } = recorded();
    step(undefined, (state) => hitOn(state, { source: "fire", kind: "burn", attackerSlot: null }));
    step(undefined, (state) => hitOn(state, { source: "fire", kind: "burn" }));
    expect(tallies.attacks["burning-ground"]?.damage).toBe(1);
    expect(tallies.attacks.torch?.damage).toBe(1);
  });
});
