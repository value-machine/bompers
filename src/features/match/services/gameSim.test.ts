import { createStickSteering } from "@/features/planet-steering/api/planetSteeringApi";
import type { PlayerInput } from "@/shared/types/gameInput.types";
import { createBombsState, stepBombs } from "@/features/bombs/api/bombsApi";
import {
  createCollectiblesState,
  stepWeaponCrates,
} from "@/features/collectibles/api/collectiblesApi";
import { stepPhysicsObjects } from "@/features/physics-objects/api/physicsObjectsApi";
import { clearCrater } from "@/features/arena/api/arenaApi";
import { EMPTY_PLAYER_INPUT } from "@/shared/utils/gameInputMapping";
import { matchMusicOf } from "@/features/match/services/matchSound";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { sampleIndexAt } from "tests/test-utils";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import { mapPlayerInputs } from "@/shared/utils/gameInputMapping";
import type { LevelDefinition } from "@/features/level/api/levelApi";
import { applyHit } from "@/features/combat/api/combatApi";
import { catchFire } from "@/features/blob-fire/api/blobFireApi";
import { ignite } from "@/features/fire/api/fireApi";
import { chillBlob, isFrozen, isIced } from "@/features/ice/api/iceApi";
import { parseLevelFile } from "@/features/level-file/api/levelFileApi";
import {
  bodyCenter,
  escapeSolid,
  hurtHeight,
  placePlayer,
  type PlayerState,
} from "@/features/player/api/playerApi";
import { downAt, toBody } from "@/shared/utils/localDown";
import type { TerrainGrid } from "@/features/arena/api/arenaApi";
import { createGameState, playersInPlay, stepGame } from "@/features/match/services/gameSim";
import { spawnsOverGround } from "@/features/match/services/spawnChoice";

const level: LevelDefinition = {
  formatVersion: 1,
  meta: { levelId: "t", title: "T" },
  settings: { cellSize: 8, gravity: 1 },
  worldSize: { w: 800, h: 400 },
  terrain: [{ shape: { type: "rect", x: 0, y: 320, w: 800, h: 32 }, materialId: "stone" }],
  spawns: [
    { x: 100, y: 200 },
    { x: 600, y: 200 },
  ],
  drops: [],
  collectibles: [],
  bounds: { x: -100, y: -100, w: 1000, h: 600 },
};

const dt = 1 / 120;
const keys = (...codes: string[]) => mapPlayerInputs({ heldKeys: new Set(codes), gamepads: [] });
const respawnDelay = DEFAULT_GAME_TUNABLES.match.respawnDelaySeconds;
/** Steps the game for `seconds` of sim time with the given inputs. */
const stepFor = (state: ReturnType<typeof createGameState>, seconds: number, inputs = keys()) => {
  for (let t = 0; t < seconds; t += dt) stepGame(state, inputs, dt);
  return state;
};
const newGame = (matchDurationS?: number) =>
  createGameState({
    level: { ...level, settings: { ...level.settings, matchDurationS } },
    tunables: DEFAULT_GAME_TUNABLES,
  });

describe("gameSim", () => {
  it("should move the keyboard-1 player right and land it on solid cells when right is held", () => {
    const state = newGame();
    for (let i = 0; i < 120; i += 1) stepGame(state, keys("KeyD"), dt);
    const player = state.players.find((p) => p.slot === 0);
    expect(player?.x).toBeGreaterThan(100 + 300);
    expect(player?.y).toBe(320);
    expect(player?.grounded).toBe(true);
    const other = state.players.find((p) => p.slot === 1);
    expect(other?.x).toBe(600);
  });

  it("should add a player only for connected slots", () => {
    const state = stepGame(newGame(), keys(), dt);
    expect(state.players.map((p) => p.slot)).toEqual([0, 1]);
  });

  it("should respawn a player who leaves the out-of-bounds zone", () => {
    const state = stepGame(newGame(), keys(), dt);
    const player = state.players[0]!;
    player.y = 2000;
    stepFor(state, respawnDelay + 0.05);
    expect(player.y).toBeLessThan(250);
  });

  it("should report the fall as an elimination and refill health when a player leaves the zone", () => {
    const state = stepGame(newGame(), keys(), dt);
    const fighter = state.combat.fighters.get("p0")!;
    fighter.health = 2;
    state.players[0]!.y = 2000;
    stepGame(state, keys(), dt);
    expect(state.combat.events).toContainEqual(
      expect.objectContaining({ type: "playerEliminated", victimSlot: 0, cause: "out-of-bounds" })
    );
    stepFor(state, respawnDelay);
    expect(fighter).toMatchObject({
      health: DEFAULT_GAME_TUNABLES.combat.maxHealth,
      eliminated: false,
    });
  });

  it("should let a rocket fly on past the bounds top when it is still inside the kill zone", () => {
    const state = stepGame(newGame(), keys(), dt);
    const start = { x: 300, y: level.bounds.y + 50 };
    state.combat.rockets.push({
      id: 99,
      kind: "rocket",
      targetId: null,
      ownerSlot: 0,
      ownerId: "p0",
      ...start,
      dirX: 0,
      dirY: -1,
      age: 0,
    });
    stepFor(state, 0.5);
    expect(state.combat.events.filter((e) => e.type === "explosion")).toEqual([]);
    expect(state.combat.rockets[0]?.y).toBeLessThan(level.bounds.y - 300);
  });

  it("should respawn a player whose last health chunk was lost to a hit", () => {
    const state = stepGame(newGame(), keys(), dt);
    const victim = state.players[1]!;
    victim.x = 300;
    state.combat.fighters.get("p1")!.health = 1;
    applyHit(
      { ...state, players: state.players },
      {
        victimSlot: 1,
        attackerSlot: 0,
        kind: "contact",
        source: "dive",
        contactPoint: { x: 300, y: 300 },
        direction: { x: -1, y: 0 },
      }
    );
    stepGame(state, keys(), dt);
    expect(state.combat.events).toContainEqual(
      expect.objectContaining({
        type: "playerEliminated",
        victimSlot: 1,
        byPlayerSlot: 0,
        cause: "dive",
      })
    );
    stepFor(state, respawnDelay);
    expect(victim.x).toBe(600); // farthest from the opponent at x = 100
    expect(state.combat.fighters.get("p1")!.health).toBe(DEFAULT_GAME_TUNABLES.combat.maxHealth);
  });

  it("should end the round and freeze players when the timer runs out", () => {
    const state = newGame(1);
    stepGame(state, keys(), dt);
    state.rules.scores[1] = 2;
    for (let i = 0; i < 130; i += 1) stepGame(state, keys(), dt);
    expect(state.round).toMatchObject({ phase: "ended", remainingSeconds: 0, winners: [1] });
    const frozenX = state.players[0]!.x;
    stepGame(state, keys("KeyD"), dt);
    expect(state.players[0]!.x).toBe(frozenX);
  });
});

describe("a tie at 0:00: the one-heart duel (tie-duel D1–D4)", () => {
  const { tieDuel, scoring } = DEFAULT_GAME_TUNABLES.match;
  const idle = keys()[0]!;
  /** Three blobs, P1 and P2 level at 4 points, P3 behind, stepped up to the buzzer. */
  const tiedAtBuzzer = (scores = [4, 4, 1]) => {
    const inputs = [0, 1, 2].map(() => ({ ...idle, connected: true }));
    const state = stepGame(newGame(1), inputs, dt);
    state.rules.scores.splice(0, 3, ...scores);
    while (!state.round.duel && state.round.phase === "playing") stepGame(state, inputs, dt);
    return { state, inputs };
  };
  const slotsInPlay = (state: ReturnType<typeof createGameState>) =>
    playersInPlay(state).map((player) => player.slot);
  const duelists = () => {
    const tied = tiedAtBuzzer();
    stepFor(tied.state, tieDuel.introSeconds + 0.05, tied.inputs);
    return tied;
  };

  it("should put only the tied blobs back in play, apart, with one heart and no weapon", () => {
    const { state } = duelists();
    expect(state.round.phase).toBe("playing");
    expect(slotsInPlay(state)).toEqual([0, 1]);
    expect(Math.abs(state.players[0]!.x - state.players[1]!.x)).toBe(500);
    for (const id of ["p0", "p1"]) {
      expect(state.combat.fighters.get(id)).toMatchObject({ health: 1, weapon: null });
    }
    // The one that watches is out without a knockout: nothing shows, scores or sounds.
    expect(state.combat.fighters.get("p2")!.eliminated).toBe(true);
    expect(state.combat.events.filter((e) => e.type === "playerEliminated")).toEqual([]);
  });

  it("should give the win to the other when one falls, without changing the score", () => {
    const { state, inputs } = duelists();
    state.players[0]!.y = 2000;
    stepGame(state, inputs, dt);
    expect(state.round).toMatchObject({ phase: "ended", winners: [1] });
    expect(state.rules.scores.slice(0, 3)).toEqual([4, 4, 1]);
    expect(scoring.fallPenalty).toBeGreaterThan(0);
  });

  it("should count holding the respawn button as out", () => {
    const { state, inputs } = duelists();
    const giveUp = inputs.map((input, slot) => ({ ...input, respawn: slot === 1 }));
    stepFor(state, DEFAULT_GAME_TUNABLES.match.selfRespawnHoldSeconds + 0.05, giveUp);
    expect(state.round).toMatchObject({ phase: "ended", winners: [0] });
  });

  it("should go on until one of three stands when three were tied", () => {
    const { state, inputs } = tiedAtBuzzer([4, 4, 4]);
    stepFor(state, tieDuel.introSeconds + 0.05, inputs);
    state.players[0]!.y = 2000;
    stepFor(state, respawnDelay + 0.5, inputs);
    expect(state.round.phase).toBe("playing");
    expect(slotsInPlay(state)).toEqual([1, 2]);
    state.players[2]!.y = 2000;
    stepGame(state, inputs, dt);
    expect(state.round).toMatchObject({ phase: "ended", winners: [1] });
  });

  /** Knocks these slots off the map in one step. */
  const dropTogether = ({ state, inputs }: ReturnType<typeof tiedAtBuzzer>, slots: number[]) => {
    for (const slot of slots) state.players[slot]!.y = 2000;
    stepGame(state, inputs, dt);
  };

  it("should start again on the same clock when both go out in the same step", () => {
    const tied = duelists();
    const { state, inputs } = tied;
    state.combat.rockets.push({
      id: 99,
      kind: "rocket",
      targetId: null,
      ownerSlot: 0,
      ownerId: "p0",
      x: 300,
      y: 100,
      dirX: 0,
      dirY: -1,
      age: 0,
    });
    dropTogether(tied, [0, 1]);
    expect(state.round).toMatchObject({ phase: "playing", winners: [], duel: { bouts: 2 } });
    expect(state.combat.rockets).toEqual([]);
    expect(slotsInPlay(state)).toEqual([]);
    const left = state.round.remainingSeconds;
    expect(left).toBeLessThan(tieDuel.seconds - tieDuel.introSeconds);
    expect(matchMusicOf(state).track).toBe("final");

    stepFor(state, tieDuel.introSeconds + 0.05, inputs);
    expect(state.round.remainingSeconds).toBeLessThan(left);
    expect(slotsInPlay(state)).toEqual([0, 1]);
    expect(Math.abs(state.players[0]!.x - state.players[1]!.x)).toBe(500);
    for (const id of ["p0", "p1"]) {
      const fighter = state.combat.fighters.get(id)!;
      expect(fighter).toMatchObject({ health: 1, weapon: null });
      expect(fighter.invulnerableUntil).toBeGreaterThan(state.timeSeconds);
    }
    dropTogether(tied, [0]);
    expect(state.round).toMatchObject({ phase: "ended", winners: [1] });
    expect(state.rules.scores.slice(0, 3)).toEqual([4, 4, 1]);
  });

  it("should bring back only the last two when a third went out before them", () => {
    const tied = tiedAtBuzzer([4, 4, 4]);
    stepFor(tied.state, tieDuel.introSeconds + 0.05, tied.inputs);
    dropTogether(tied, [0]);
    stepFor(tied.state, 0.5, tied.inputs);
    dropTogether(tied, [1, 2]);
    stepFor(tied.state, respawnDelay + 0.5, tied.inputs);
    expect(tied.state.round.phase).toBe("playing");
    expect(slotsInPlay(tied.state)).toEqual([1, 2]);
  });

  it("should be a draw when the time runs out, restarts included", () => {
    const tied = duelists();
    dropTogether(tied, [0, 1]);
    stepFor(tied.state, tieDuel.seconds - tieDuel.introSeconds, tied.inputs);
    expect(tied.state.round).toMatchObject({ phase: "ended", winners: [0, 1] });
  });

  it("should be a draw when both go out with too little time left for another bout", () => {
    const tied = duelists();
    tied.state.round.remainingSeconds =
      tieDuel.introSeconds + DEFAULT_GAME_TUNABLES.match.spawnProtectionSeconds;
    dropTogether(tied, [0, 1]);
    expect(tied.state.round).toMatchObject({ phase: "ended", winners: [0, 1] });
  });

  it("should give no second heart when a duelist touches a health pickup", () => {
    const { state, inputs } = duelists();
    const { x, y } = state.players[0]!;
    state.fixedPickups.push({
      itemId: "health",
      pointIndex: 0,
      x,
      y: y - 14,
      respawnTimer: 0,
      presentSeconds: 1,
    });
    stepFor(state, 0.2, inputs);
    expect(state.combat.fighters.get("p0")!.health).toBe(1);
    expect(state.fixedPickups[0]!.respawnTimer).toBe(0);
  });

  it("should leave a late joiner out until the next round", () => {
    const { state, inputs } = duelists();
    stepGame(state, [...inputs, { ...idle, connected: true }], dt);
    expect(state.players.map((player) => player.slot)).toEqual([0, 1, 2]);
  });

  it("should start the final music over after a short silence", () => {
    const { state, inputs } = tiedAtBuzzer();
    expect(matchMusicOf(state).track).toBeNull();
    stepFor(state, tieDuel.introSeconds + 0.05, inputs);
    expect(matchMusicOf(state).track).toBe("final");
    expect(matchMusicOf(state).offsetSeconds).toBeLessThan(1);
  });
});

describe("gameSim level settings", () => {
  it("should scale gravity and override the round length from the level settings", () => {
    const state = createGameState({
      level: { ...level, settings: { cellSize: 8, gravity: 0.5, matchDurationS: 60 } },
      tunables: DEFAULT_GAME_TUNABLES,
    });
    expect(state.tunables.world.gravity).toBe(DEFAULT_GAME_TUNABLES.world.gravity * 0.5);
    expect(state.round.remainingSeconds).toBe(60);
  });

  it("should run on a level with unknown IDs and report them", () => {
    const state = createGameState({
      level: {
        ...level,
        terrain: [
          {
            shape: { type: "rect", x: 0, y: 320, w: 800, h: 32 },

            materialId: "lava",
          },
        ],
      },
      tunables: DEFAULT_GAME_TUNABLES,
    });
    expect(state.levelWarnings).toEqual(['terrain[0]: unknown material "lava", using "stone"']);
    for (let i = 0; i < 120; i += 1) stepGame(state, keys(), dt);
    expect(state.players[0]?.grounded).toBe(true);
  });
});

describe("gameSim — dive headbutt", () => {
  // Acceptance test of the dive-headbutt lap (BRIEF.md § Success check).
  it("should land one typed dive hit and knock the opponent away when player 1 fires toward them", () => {
    const state = createGameState({
      level: {
        ...level,
        spawns: [
          { x: 300, y: 320 },
          { x: 360, y: 320 },
        ],
      },
      tunables: DEFAULT_GAME_TUNABLES,
    });
    stepGame(state, keys(), dt);
    const hits = [];
    let victimFarthestX = 0;
    for (let i = 0; i < 90; i += 1) {
      // Fire + right for the first steps only (one press), then hands off.
      stepGame(state, i < 3 ? keys("KeyF", "KeyD") : keys(), dt);
      hits.push(...state.dive.hits);
      victimFarthestX = Math.max(victimFarthestX, state.players[1]!.x);
    }
    expect(hits).toHaveLength(1);
    // Player 2 spawns facing right, away from the attacker: a back hit.
    expect(hits[0]).toMatchObject({
      attackerSlot: 0,
      victimSlot: 1,
      kind: "contact",
      source: "dive",
      zone: "back",
      damage: DEFAULT_GAME_TUNABLES.combat.hitDamage.contact.back,
    });
    expect(state.combat.fighters.get("p1")?.health).toBe(
      DEFAULT_GAME_TUNABLES.combat.maxHealth - DEFAULT_GAME_TUNABLES.combat.hitDamage.contact.back
    );
    expect(hits[0]!.impulse.x).toBeGreaterThan(0);
    // Knocked away like a direct rocket hit (bash-matches-rocket lap).
    expect(victimFarthestX).toBeGreaterThan(360 + 2 * DEFAULT_GAME_TUNABLES.player.width);
  });

  const closeSpawns = () => {
    const state = createGameState({
      level: {
        ...level,
        spawns: [
          { x: 300, y: 320 },
          { x: 360, y: 320 },
        ],
      },
      tunables: DEFAULT_GAME_TUNABLES,
    });
    stepGame(state, keys(), dt);
    return state;
  };
  /** Player 1 presses fire + right once, then the sim runs until the dive hits (or gives up). */
  const diveUntilHit = (state: ReturnType<typeof createGameState>): void => {
    for (let i = 0; i < 90 && (i < 3 || state.dive.hits.length === 0); i += 1) {
      stepGame(state, i < 3 ? keys("KeyF", "KeyD") : keys(), dt);
    }
  };

  it("should score the kill and give the victim a fresh dive and no roll when a dive takes the last chunk", () => {
    const state = closeSpawns();
    const victim = state.players[1]!;
    state.combat.fighters.get(victim.id)!.health = 1;
    diveUntilHit(state);
    expect(state.dive.hits).toHaveLength(1);
    expect(state.rules.scores[0]).toBe(DEFAULT_GAME_TUNABLES.match.scoring.kill);
    expect(state.rules.respawnAt.has(victim.id)).toBe(true);
    stepFor(state, respawnDelay + 0.05);
    expect(state.rules.respawnAt.has(victim.id)).toBe(false);
    expect(victim.rollSource).toBeNull();
    expect(state.dive.motions[victim.id]).toMatchObject({ phase: "idle", stagger: 0, cooldown: 0 });
    expect(state.combat.fighters.get(victim.id)!.invulnerableUntil).toBeGreaterThan(
      state.timeSeconds
    );
  });

  it("should not bump or hit a player who is waiting to respawn", () => {
    const state = closeSpawns();
    const waiting = state.players[1]!;
    state.rules.respawnAt.set(waiting.id, state.timeSeconds + 10);
    const before = { x: waiting.x, y: waiting.y };
    for (let i = 0; i < 90; i += 1) {
      stepGame(state, i < 3 ? keys("KeyF", "KeyD") : keys(), dt);
      expect(state.dive.hits).toHaveLength(0);
    }
    expect({ x: waiting.x, y: waiting.y }).toEqual(before);
    expect(state.players[0]!.x).toBeGreaterThan(360);
  });
});

describe("gameSim — headbutt reset", () => {
  /** One player standing at x 100; a headbutt reset hangs in the air at (100, 120). */
  const gameWithRefill = () => {
    const state = createGameState({
      level: { ...level, collectibles: [{ at: { x: 100, y: 120 }, itemId: "dive-reset" }] },
      tunables: DEFAULT_GAME_TUNABLES,
    });
    stepFor(state, 1);
    return { state, player: state.players[0]!, refill: state.fixedPickups[0]! };
  };

  it("should leave the pickup in place when a player who still holds the charge flies through it", () => {
    const { state, player, refill } = gameWithRefill();
    player.y = 130;
    player.grounded = false;
    stepGame(state, keys(), dt);
    expect(refill.respawnTimer).toBe(0);
  });

  it("should refill the dive mid-air when a player with a spent charge touches it", () => {
    const { state, player, refill } = gameWithRefill();
    player.y = 130;
    player.grounded = false;
    state.dive.motions[player.id]!.charged = false;
    stepGame(state, keys(), dt);
    expect(refill.respawnTimer).toBeGreaterThan(0);
    expect(state.dive.motions[player.id]!.charged).toBe(true);
    expect(state.dive.refillCounts[player.id]).toBe(1);
  });
});

describe("gameSim — health pickup (health-pickups D3)", () => {
  /** One player standing at x 100; a health pickup sits at (100, 120). */
  const gameWithHealth = () => {
    const state = createGameState({
      level: { ...level, collectibles: [{ at: { x: 100, y: 120 }, itemId: "health" }] },
      tunables: DEFAULT_GAME_TUNABLES,
    });
    stepFor(state, 1);
    const player = state.players[0]!;
    player.y = 130;
    player.grounded = false;
    return { state, player, pickup: state.fixedPickups[0]! };
  };
  const { maxHealth } = DEFAULT_GAME_TUNABLES.combat;

  it("should leave the pickup in place when a player at full health touches it", () => {
    const { state, pickup } = gameWithHealth();
    stepGame(state, keys(), dt);
    expect(pickup.respawnTimer).toBe(0);
  });

  it("should give one chunk back and count the heal when a hurt player touches it", () => {
    const { state, player, pickup } = gameWithHealth();
    state.combat.fighters.get(player.id)!.health = maxHealth - 2;
    stepGame(state, keys(), dt);
    expect(pickup.respawnTimer).toBeGreaterThan(0);
    expect(state.combat.fighters.get(player.id)!.health).toBe(maxHealth - 1);
    expect(state.combat.healCounts[player.id]).toBe(1);
  });
});

describe("gameSim — burning blobs (fire-burn b2)", () => {
  it("should run a burning blob from the fire and take only the first chunk when it crouches", () => {
    const state = stepGame(newGame(), keys(), dt);
    const player = state.players[0]!;
    const startX = player.x;
    // The fire came from the left (the floor ends 100 units left of the spawn: it would run off).
    catchFire(state.blobFire, player, { now: state.timeSeconds, fromX: startX - 50, bySlot: 1 });
    stepFor(state, 0.3);
    expect(player.x).toBeGreaterThan(startX + 40);
    // Crouching is the player's own input: the flee stops; the mid-burn chunk still lands (not
    // halved), the end chunk is skipped (owner fire-burn D10).
    stepFor(state, DEFAULT_GAME_TUNABLES.fire.blob.burnSeconds - 0.25, keys("KeyS"));
    expect(state.blobFire.blobs.size).toBe(0);
    expect(state.blobFire.blobMoments.map((moment) => moment.kind)).toEqual(["smoke"]);
    expect(state.combat.fighters.get(player.id)?.health).toBe(
      DEFAULT_GAME_TUNABLES.combat.maxHealth - 1
    );
    expect(state.combat.fighters.get(player.id)?.lastHitBySlot).toBe(1);
  });
});

describe("gameSim — moving parts (LEVEL_FORMAT § 11)", () => {
  it("should carry a standing player up with a rising lift when the level has a moving part", () => {
    // A lift under the slot-0 spawn rises 160 and back every 4 s (LEVEL_FORMAT § 11).
    const lift = {
      shape: { type: "rect", x: 40, y: 288, w: 120, h: 32 },
      materialId: "stone",
    } as const;
    const state = createGameState({
      level: {
        ...level,
        terrain: [...level.terrain, lift],
        movers: [
          {
            motion: { kind: "slide", offset: { x: 0, y: -160 }, periodS: 4, phase: 0 },
            pivot: { x: 100, y: 304 },
            terrainIndices: [1],
          },
        ],
      },
      tunables: DEFAULT_GAME_TUNABLES,
    });
    stepFor(state, 2);
    const player = state.players.find((p) => p.slot === 0)!;
    expect(player.grounded).toBe(true);
    expect(player.x).toBeCloseTo(100, 0);
    expect(Math.abs(player.y - 128)).toBeLessThan(3);
  });
});

describe("gameSim — joining next to a moving part (level-orbit D4)", () => {
  it("should join a player at an open spawn when a moving part covers its slot spawn", () => {
    // A slow spinning block sits over the slot-0 spawn (100, 200) at time 0 (moving-parts D15).
    const block = {
      shape: { type: "rect", x: 60, y: 140, w: 80, h: 80 },
      materialId: "stone",
    } as const;
    const state = createGameState({
      level: {
        ...level,
        terrain: [...level.terrain, block],
        movers: [
          {
            motion: { kind: "spin", periodS: 20, phase: 0, direction: 1 },
            pivot: { x: 100, y: 180 },
            terrainIndices: [1],
          },
        ],
      },
      tunables: DEFAULT_GAME_TUNABLES,
    });
    stepGame(state, keys(), dt);
    const player = state.players.find((p) => p.slot === 0)!;
    // Both keyboard players share the one open spawn, so the first step's bump moves them apart.
    expect(Math.abs(player.x - 600)).toBeLessThan(30);
  });
});

describe("gameSim — moving parts squeeze and crush (owner D13, change round on #64)", () => {
  it("should eliminate a player a moving part squeezes against a wall (crush)", () => {
    // Slot 0 spawns at x 100 between a slider (x 0–60) and a wall (x 180–220); the slider runs
    // right 160 in 2 s (LEVEL_FORMAT § 11, owner crush rule D13).
    const wall = {
      shape: { type: "rect", x: 180, y: 200, w: 40, h: 120 },
      materialId: "stone",
    } as const;
    const slider = {
      shape: { type: "rect", x: 0, y: 260, w: 60, h: 60 },
      materialId: "stone",
    } as const;
    const state = createGameState({
      level: {
        ...level,
        terrain: [...level.terrain, wall, slider],
        movers: [
          {
            motion: { kind: "slide", offset: { x: 160, y: 0 }, periodS: 4, phase: 0 },
            pivot: { x: 30, y: 290 },
            terrainIndices: [2],
          },
        ],
      },
      tunables: DEFAULT_GAME_TUNABLES,
    });
    stepFor(state, 2);
    const crush = state.combat.events.find(
      (event) => event.type === "playerEliminated" && event.cause === "crush"
    );
    expect(crush).toMatchObject({ victimSlot: 0, squeeze: { mover: 0 } });
  });

  it("should let a player squeezed into a gap of 80% of its width survive, jump out and recover", () => {
    // Same wall; the slider stops 22 units short of it (22 / 28 ≈ 0.79), owner change round on #64.
    const wall = {
      shape: { type: "rect", x: 180, y: 200, w: 40, h: 120 },
      materialId: "stone",
    } as const;
    const slider = {
      shape: { type: "rect", x: 0, y: 260, w: 60, h: 60 },
      materialId: "stone",
    } as const;
    const state = createGameState({
      level: {
        ...level,
        terrain: [...level.terrain, wall, slider],
        movers: [
          {
            motion: { kind: "slide", offset: { x: 98, y: 0 }, periodS: 4, phase: 0 },
            pivot: { x: 30, y: 290 },
            terrainIndices: [2],
          },
        ],
      },
      tunables: DEFAULT_GAME_TUNABLES,
    });
    stepFor(state, 2);
    const player = state.players.find((p) => p.slot === 0)!;
    expect(player.squeeze?.scale).toBeLessThan(0.9);
    const yBefore = player.y;
    stepFor(state, 0.15, keys("Space"));
    expect(player.y).toBeLessThan(yBefore - 20);
    stepFor(state, 2);
    expect(player.squeeze).toBeNull();
    const crushed = state.combat.events.some(
      (event) => event.type === "playerEliminated" && event.cause === "crush"
    );
    expect(crushed).toBe(false);
    expect(state.combat.fighters.get(player.id)?.eliminated).toBe(false);
  });

  it("should play a part's declared end sound at each turning point and nothing for a silent part", () => {
    const lift = {
      shape: { type: "rect", x: 300, y: 200, w: 80, h: 24 },
      materialId: "stone",
    } as const;
    const mover = {
      motion: { kind: "slide", offset: { x: 0, y: -80 }, periodS: 2, phase: 0 },
      pivot: { x: 340, y: 212 },
      terrainIndices: [1],
    } as const;
    const withSounds = (sounds?: { end: string }) =>
      createGameState({
        level: {
          ...level,
          terrain: [...level.terrain, lift],
          movers: [{ ...mover, ...(sounds && { sounds }) }],
        },
        tunables: DEFAULT_GAME_TUNABLES,
      });
    // The event log keeps only recent events, so collect them step by step.
    const partSounds = (state: ReturnType<typeof newGame>, seconds: number) => {
      const seen = new Set<number>();
      for (let t = 0; t < seconds; t += dt) {
        stepGame(state, keys(), dt);
        for (const event of state.combat.events)
          if (event.type === "partSound") seen.add(event.seq);
      }
      return seen.size;
    };
    // Ends at 1 s (top) and 2 s (rest) of a 2 s slide.
    expect(partSounds(withSounds({ end: "thud" }), 2.05)).toBe(2);
    expect(partSounds(withSounds(), 2.05)).toBe(0);
  });
});

describe("gameSim — beam clash (beam-clash D1, the steam wall)", () => {
  const C = DEFAULT_GAME_TUNABLES.combat;
  /**
   * Two blobs 90 units apart, facing each other and holding fire for a second. Spray recoil is
   * off so the blobs hold their spots (with it, each slides back out of reach; spray-recoil D1).
   */
  const sprayHeadOn = (left: "torch" | "freeze-ray", right: "torch" | "freeze-ray") => {
    const steady = {
      ...DEFAULT_GAME_TUNABLES,
      combat: { ...C, torch: { ...C.torch, recoil: 0 }, freezeRay: { ...C.freezeRay, recoil: 0 } },
    };
    const state = stepFor(createGameState({ level, tunables: steady }), 3);
    const [a, b] = [state.players[0]!, state.players[1]!];
    a.x = 300;
    b.x = 390;
    const ammoOf = (itemId: "torch" | "freeze-ray") =>
      itemId === "torch" ? C.torch.ammo : C.freezeRay.ammo;
    state.combat.fighters.get(a.id)!.weapon = { itemId: left, ammo: ammoOf(left) };
    state.combat.fighters.get(b.id)!.weapon = { itemId: right, ammo: ammoOf(right) };
    const inputs = keys().map((input, slot) =>
      slot < 2 ? { ...input, fire: true, aimX: slot === 0 ? 1 : -1, aimY: 0 } : input
    );
    stepFor(state, 1, inputs);
    return { state, a, b };
  };

  it("should stop both beams where they meet when a torch and a freeze ray spray head-on", () => {
    const { state, a, b } = sprayHeadOn("torch", "freeze-ray");

    expect(state.combat.beamClashes).toHaveLength(1);
    // Neither beam got past: the ray holder does not burn, the torch holder gathers no chill,
    // and neither was pushed.
    expect(state.blobFire.blobs.size).toBe(0);
    expect(isIced(state.ice, a)).toBe(false);
    expect(a.x).toBeCloseTo(300, 0);
    expect(b.x).toBeCloseTo(390, 0);
  });

  it("should still land a beam when the other blob holds the same element", () => {
    const { state, b } = sprayHeadOn("torch", "torch");

    expect(state.combat.beamClashes).toEqual([]);
    expect(state.blobFire.caughtCounts[b.id] ?? 0).toBeGreaterThan(0);
  });
});

describe("gameSim — ice blocks (ice-frozen-blobs D1–D7)", () => {
  const B = DEFAULT_GAME_TUNABLES.ice.blob;
  /** A game past spawn protection with player 0 frozen solid. */
  const withFrozenBlob = () => {
    const state = stepFor(newGame(), 3);
    const player = state.players[0]!;
    const chill = {
      bySlot: 1,
      now: state.timeSeconds,
      dt: B.freezeSeconds,
      terrain: state.arena.terrain,
      tunables: state.tunables,
    };
    chillBlob(state.ice, player, chill);
    return { state, player };
  };

  it("should ignore a frozen blob's move input and give control back when the block ends", () => {
    const { state, player } = withFrozenBlob();
    const startX = player.x;
    stepFor(state, B.frozenSeconds - 0.2, keys("KeyD"));
    expect(isFrozen(state.ice, player)).toBe(true);
    expect(player.x).toBeCloseTo(startX, 0);
    stepFor(state, 0.7, keys("KeyD"));
    expect(isFrozen(state.ice, player)).toBe(false);
    expect(player.x).toBeGreaterThan(startX + 50);
  });

  it("should shatter the block and keep the hit when a hit lands on a frozen blob", () => {
    const { state, player } = withFrozenBlob();
    applyHit(
      { ...state, players: state.players },
      {
        victimSlot: 0,
        attackerSlot: 1,
        kind: "contact",
        source: "dive",
        contactPoint: { x: player.x, y: player.y },
        direction: { x: 1, y: 0 },
      }
    );
    stepGame(state, keys(), dt);
    expect(isFrozen(state.ice, player)).toBe(false);
    expect(state.ice.blobMoments.map((moment) => moment.kind)).toContain("shatter");
    // The hit itself is untouched: the chunks it took are gone.
    expect(state.combat.fighters.get(player.id)?.health).toBeLessThan(
      DEFAULT_GAME_TUNABLES.combat.maxHealth
    );
  });

  it("should take the shatter damage on top when a hit lands on a frozen blob", () => {
    const { state, player } = withFrozenBlob();
    stepGame(state, keys(), dt);
    const result = applyHit(
      { ...state, players: state.players },
      {
        victimSlot: 0,
        attackerSlot: 1,
        kind: "contact",
        source: "dive",
        contactPoint: { x: player.x, y: player.y },
        direction: { x: -player.facing, y: 0 },
      }
    );
    const C = DEFAULT_GAME_TUNABLES.combat;
    expect(result.damage).toBe(C.hitDamage.contact.front + B.shatterDamage);
  });

  it("should melt the block and not leave the blob burning when fire touches a frozen blob", () => {
    const { state, player } = withFrozenBlob();
    catchFire(state.blobFire, player, { now: state.timeSeconds, fromX: player.x - 50, bySlot: 1 });
    stepGame(state, keys(), dt);
    expect(isIced(state.ice, player)).toBe(false);
    expect(state.blobFire.blobs.size).toBe(0);
    expect(state.ice.blobMoments.map((moment) => moment.kind)).toContain("melt");
  });

  it("should put a burning blob out and keep no chill when a freeze ray reaches it", () => {
    const state = stepFor(newGame(), 3);
    const player = state.players[0]!;
    catchFire(state.blobFire, player, { now: state.timeSeconds, fromX: player.x - 50, bySlot: 1 });
    chillBlob(state.ice, player, {
      bySlot: 1,
      now: state.timeSeconds,
      dt,
      terrain: state.arena.terrain,
      tunables: state.tunables,
    });
    stepGame(state, keys(), dt);
    expect(state.blobFire.blobs.size).toBe(0);
    expect(isIced(state.ice, player)).toBe(false);
    expect(state.combat.fighters.get(player.id)?.health).toBe(
      DEFAULT_GAME_TUNABLES.combat.maxHealth
    );
  });
});

// Owner reports (2026-11-18), on the crusher test level's squeezer: a block (x 920–968) that
// slides 60 right toward a post (x 1048), leaving a 20-wide gap at its closest (t = 2 s).
const CRUSHER_LEVEL = (() => {
  const file = readFileSync(
    path.join(process.cwd(), "public/level-kit/v2/crusher-test-level.html"),
    "utf8"
  );
  const parsed = parseLevelFile(file);
  if (!parsed.ok) throw new Error("crusher test level did not parse");
  return parsed.level;
})();
const FLOOR_TOP = 840;

/** The crusher level with player 0 placed at `at`, holding `held(t)` for `seconds`. */
function onSqueezer(at: { x: number; y: number }, held: (t: number) => string[], seconds: number) {
  const state = createGameState({ level: CRUSHER_LEVEL, tunables: DEFAULT_GAME_TUNABLES });
  stepGame(state, keys(), dt);
  const player = state.players[0]!;
  Object.assign(player, { x: at.x, y: at.y, vx: 0, vy: 0 });
  for (let i = 0; i < seconds / dt; i += 1) stepGame(state, keys(...held(i * dt)), dt);
  return player;
}

describe("gameSim — leaving a squeeze", () => {
  it("should free the player at full size on the floor when the squeezing block pulls back", () => {
    // Squeezed against the post from 1.5 s to 2.5 s, then the block slides away.
    const player = onSqueezer({ x: 1036, y: FLOOR_TOP }, () => [], 4);
    expect(player.squeeze).toBeNull();
    expect(player.y).toBeCloseTo(FLOOR_TOP, 0);
    // Stayed by the post: not dragged along with the block (it is back near x 944).
    expect(player.x).toBeGreaterThan(1030);
  });

  it("should not stick the player to the block when it rides it into the post and the block leaves", () => {
    // Runs right off the block's top into the gap by the post, then lets go of the keys.
    const player = onSqueezer({ x: 944, y: 768 }, (t) => (t < 2 ? ["KeyD"] : []), 5);
    expect(player.squeeze).toBeNull();
    expect(player.y).toBeCloseTo(FLOOR_TOP, 0);
    expect(player.x).toBeGreaterThan(1030);
  });
});

/** Player 1 armed with a full rocket launcher, standing on the floor (spawns are 120 up). */
const armedGame = () => {
  const state = newGame();
  stepFor(state, 1);
  state.combat.fighters.get("p0")!.weapon = {
    itemId: "rocket-launcher",
    ammo: DEFAULT_GAME_TUNABLES.combat.rocket.ammo,
  };
  return state;
};
/** Jumps, lets go, then presses jump again high in the air while holding `extra` keys. */
const jumpThenAirPress = (state: ReturnType<typeof createGameState>, ...extra: string[]) => {
  stepFor(state, 0.05, keys("Space"));
  stepFor(state, 0.25);
  stepGame(state, keys("Space", ...extra), dt);
};

describe("gameSim — jump dive (double-jump-bash D1)", () => {
  // Acceptance test of the double-jump-bash lap (BRIEF.md § Success check).
  it("should start the dive and fire no rocket when an armed player presses jump in mid-air", () => {
    const state = armedGame();
    jumpThenAirPress(state, "KeyD");
    stepFor(state, DEFAULT_GAME_TUNABLES.dive.windupSeconds + 2 * dt);
    const motion = state.dive.motions.p0;
    expect(motion?.phase).toBe("travel");
    expect(motion?.dirX).toBeCloseTo(1);
    expect(state.combat.fighters.get("p0")?.weapon?.ammo).toBe(
      DEFAULT_GAME_TUNABLES.combat.rocket.ammo
    );
  });

  it("should roll on when jump is still held as the jump dive ends", () => {
    const state = armedGame();
    jumpThenAirPress(state, "KeyD");
    const d = DEFAULT_GAME_TUNABLES.dive;
    stepFor(state, d.windupSeconds + d.travelSeconds + 2 * dt, keys("Space", "KeyD"));
    expect(state.players[0]!.rollSource).toBe("dash");
  });

  it("should not dive when the first jump press leaves the ground", () => {
    const state = armedGame();
    stepFor(state, 0.2, keys("Space"));
    expect(state.dive.motions.p0?.phase ?? "idle").toBe("idle");
  });
});

describe("gameSim — jump dive rules (double-jump-bash D2, D5, D17)", () => {
  it("should dive straight up from a jump press with no stick, and along facing from fire", () => {
    const jumped = armedGame();
    jumpThenAirPress(jumped);
    stepFor(jumped, DEFAULT_GAME_TUNABLES.dive.windupSeconds + 2 * dt);
    expect(jumped.dive.motions.p0).toMatchObject({ phase: "travel", dirX: 0, dirY: -1 });

    const fired = newGame();
    stepFor(fired, 1);
    stepFor(fired, 0.05, keys("Space"));
    stepFor(fired, 0.25);
    stepGame(fired, keys("KeyF"), dt);
    stepFor(fired, DEFAULT_GAME_TUNABLES.dive.windupSeconds + 2 * dt);
    expect(fired.dive.motions.p0).toMatchObject({ phase: "travel", dirX: 1, dirY: 0 });
  });

  it("should start one dive only when fire and jump are pressed on the same step", () => {
    const state = newGame();
    stepFor(state, 1);
    stepFor(state, 0.05, keys("Space"));
    stepFor(state, 0.25);
    stepGame(state, keys("Space", "KeyF", "KeyD"), dt);
    stepFor(state, 1);
    // One dive spent the charge; the second press found nothing to start.
    expect(state.dive.motions.p0?.trigger).toBe("fire");
    expect(state.players[0]!.moveRollCount).toBe(0);
  });

  it("should not dive again with a jump press while the airtime's dive is spent", () => {
    const state = armedGame();
    jumpThenAirPress(state, "KeyD");
    const d = DEFAULT_GAME_TUNABLES.dive;
    stepFor(state, d.windupSeconds + d.travelSeconds + d.recoverySeconds + 0.05);
    expect(state.players[0]!.grounded).toBe(false);
    const travels = () => state.dive.motions.p0?.phase === "travel";
    stepGame(state, keys("Space", "KeyA"), dt);
    let dived = false;
    for (let i = 0; i < 40; i += 1) {
      stepGame(state, keys("Space"), dt);
      dived ||= travels();
    }
    expect(dived).toBe(false);
  });

  it("should jump, not dive, when a spent air press is followed by landing", () => {
    const state = armedGame();
    jumpThenAirPress(state, "KeyD");
    // Fall back to the floor with the dive spent, pressing jump just before touching down.
    let pressed = false;
    for (let i = 0; i < 400 && !state.players[0]!.grounded; i += 1) {
      const near = 320 - state.players[0]!.y < 40;
      stepGame(state, near && !pressed ? keys("Space") : keys(), dt);
      if (near) pressed = true;
    }
    const jumpsBefore = state.players[0]!.jumpCount;
    stepFor(state, 0.2);
    expect(state.dive.motions.p0?.phase === "windup").toBe(false);
    expect(state.players[0]!.jumpCount).toBeGreaterThanOrEqual(jumpsBefore);
  });

  it("should hit like a fire dive when a jump dive strikes a rival", () => {
    const state = createGameState({
      level: {
        ...level,
        spawns: [
          { x: 300, y: 320 },
          { x: 362, y: 320 },
        ],
      },
      tunables: DEFAULT_GAME_TUNABLES,
    });
    stepFor(state, 1);
    state.combat.fighters.get("p0")!.weapon = { itemId: "rocket-launcher", ammo: 6 };
    stepFor(state, 0.05, keys("Space"));
    stepFor(state, 0.03);
    const hits = [];
    stepGame(state, keys("Space", "KeyD", "KeyS"), dt);
    for (let i = 0; i < 90 && hits.length === 0; i += 1) {
      stepGame(state, keys(), dt);
      hits.push(...state.dive.hits);
    }
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ attackerSlot: 0, victimSlot: 1, source: "dive" });
    expect(hits[0]!.damage).toBeGreaterThan(0);
    // The ricochet pops the attacker up with the dive ready again.
    expect(state.players[0]!.vy).toBeLessThan(0);
    expect(state.dive.motions.p0?.charged).toBe(true);
  });
});

describe("gameSim — roll carry into a dive (double-jump-bash D12, D13)", () => {
  /** Player 1 rolling along the floor at `speed` (fire held), unlocked; null = standing. */
  const travelled = (speed: number | null): number => {
    const state = newGame();
    stepFor(state, 1);
    const player = state.players[0]!;
    if (speed !== null) {
      player.rollSource = "dash";
      player.rollHoldButton = "fire";
      player.vx = speed;
    }
    stepGame(state, keys("KeyF", "KeyD"), dt);
    stepFor(state, DEFAULT_GAME_TUNABLES.dive.windupSeconds);
    const from = player.x;
    stepFor(state, DEFAULT_GAME_TUNABLES.dive.travelSeconds - dt);
    return player.x - from;
  };

  it("should dive clearly farther out of a fast roll than from standing", () => {
    expect(travelled(1150)).toBeGreaterThan(travelled(null) * 1.25);
  });

  it("should cap the dive's carried speed", () => {
    const d = DEFAULT_GAME_TUNABLES.dive;
    expect(travelled(3000)).toBeLessThanOrEqual(d.rollCarryMax * d.travelSeconds + 1);
  });

  it("should not dive out of a roll that is still locked by a hit", () => {
    const state = newGame();
    stepFor(state, 1);
    const player = state.players[0]!;
    player.rollSource = "hit";
    player.rollLockSeconds = 1;
    stepGame(state, keys("KeyF", "KeyD"), dt);
    stepFor(state, 0.1);
    expect(state.dive.motions.p0?.phase ?? "idle").toBe("idle");
  });
});

/**
 * Routes a built-in level is designed around, run in the real sim. Bobsled Run's last gap must
 * need the roll (owner, bobsled-run-roll): a running jump + late dive falls short, a roll down the
 * ice chute and a jump + dive out of it lands on the crown.
 */
type RouteGame = ReturnType<typeof createGameState>;

const loadLevel = (file: string): LevelDefinition => {
  const result = parseLevelFile(readFileSync(`public/levels/${file}`, "utf8"));
  if (!result.ok) throw new Error(`${file} does not import`);
  return result.level;
};

const bobsled = loadLevel("bobsled-run.html");
const RUNWAY_EDGE = 1290;
const CROWN = { from: 2100, to: 2380, top: 760 };

/** Player 1 on its spawn, player 2 parked on the far floor out of the way. */
const newRun = (): RouteGame => {
  const game = createGameState({ level: bobsled, tunables: DEFAULT_GAME_TUNABLES });
  stepGame(game, keys(), dt);
  Object.assign(game.players[1]!, { x: 2300, y: 1150, vx: 0, vy: 0 });
  for (let i = 0; i < 60; i += 1) stepGame(game, keys(), dt);
  return game;
};

const onCrown = (game: RouteGame): boolean => {
  const p = game.players[0]!;
  return p.grounded && Math.abs(p.y - CROWN.top) < 2 && p.x >= CROWN.from && p.x <= CROWN.to;
};

/**
 * From the runway edge: jump (held to `releaseAt`), press jump again at `diveAt` for a level dive
 * right, `extra` held throughout (fire keeps a roll going). True if it lands on the crown.
 */
function jumpAndDiveFromEdge(game: RouteGame, plan: { diveAt: number; extra: string[] }): boolean {
  stepGame(game, keys("KeyD", "Space", ...plan.extra), dt);
  for (let t = dt; t < 2.5; t += dt) {
    const press = Math.abs(t - plan.diveAt) < dt / 2;
    const holdJump = t < plan.diveAt - 0.03 && t < 0.6;
    const jump = press || holdJump ? ["Space"] : [];
    stepGame(game, keys("KeyD", ...jump, ...plan.extra), dt);
    if (onCrown(game)) return true;
  }
  return false;
}

describe("level routes — Bobsled Run needs the roll", () => {
  it("should miss the crown with a running jump and a dive at any moment when there is no roll", () => {
    for (let diveAt = 0.5; diveAt <= 1.25; diveAt += 0.05) {
      const game = newRun();
      const p = game.players[0]!;
      Object.assign(p, { x: 1200, y: 700 });
      for (let i = 0; i < 400 && p.x < RUNWAY_EDGE - 6; i += 1) stepGame(game, keys("KeyD"), dt);
      expect(jumpAndDiveFromEdge(game, { diveAt, extra: [] })).toBe(false);
    }
  });

  it("should land on the crown after diving onto the chute, rolling down and jumping out of the roll", () => {
    const game = newRun();
    const p = game.players[0]!;
    // Walk off the tower onto the chute, then dive down along it and hold fire: the dash roll.
    for (let i = 0; i < 300 && p.x < 600; i += 1) stepGame(game, keys("KeyD"), dt);
    stepGame(game, keys("KeyF", "KeyD", "KeyS"), dt);
    for (let i = 0; i < 600 && p.x < RUNWAY_EDGE - 6; i += 1)
      stepGame(game, keys("KeyF", "KeyD"), dt);
    expect(p.rollSource).toBe("dash");
    expect(jumpAndDiveFromEdge(game, { diveAt: 1.0, extra: ["KeyF"] })).toBe(true);
  });
});

/**
 * Headbutt vs direct rocket on the shipped levels (owner, bash-matches-rocket lap: a direct bash
 * pushes exactly like a direct rocket hit). A blob stands on each spawn and is hit from the level's
 * middle side, pushing it toward the near edge: by a headbutt from 70 units, or by a rocket flying
 * level into its middle. Player 1 is the attacker (parked in a corner for the rocket).
 */
type KnockGame = ReturnType<typeof createGameState>;
/**
 * Every shipped level's geometry, without its physics objects: this sweep compares how far a
 * headbutt and a rocket push a standing blob, and a ball next to a spawn would block one slide
 * or catch the rocket instead (physics-objects lap). Terrain objects (trees) stay.
 */
const withoutPhysicsObjects = (level: LevelDefinition): LevelDefinition => ({
  ...level,
  objects: level.objects?.filter((object) => object.terrainIndices.length > 0),
});
const SHIPPED_LEVELS = readdirSync("public/levels").map(loadLevel).map(withoutPhysicsObjects);
/** Fire held this long starts the dive (a grounded headbutt: wind-up, then travel). */
const DIVE_HOLD_STEPS = 30;

/** The level with player 2 settled on spawn `index`, player 1 parked in a corner. */
const freshGames = new Map<LevelDefinition, KnockGame>();
/**
 * A new game on `level`: built once per level (rasterising the terrain is most of the sweep's
 * cost), then deep-copied for each spawn run, so the sweep stays inside the test timeout as
 * levels are added.
 */
const freshGame = (level: LevelDefinition): KnockGame => {
  let built = freshGames.get(level);
  if (!built) {
    built = createGameState({ level, tunables: DEFAULT_GAME_TUNABLES });
    freshGames.set(level, built);
  }
  return structuredClone(built);
};

const standOnSpawn = (level: LevelDefinition, index: number): KnockGame | null => {
  const game = freshGame(level);
  stepGame(game, keys(), dt);
  Object.assign(game.players[1]!, { ...level.spawns[index]!, vx: 0, vy: 0 });
  const corner = { x: level.bounds.x + 10, y: level.bounds.y + 10, vx: 0, vy: 0 };
  for (let i = 0; i < 90; i += 1) {
    Object.assign(game.players[0]!, corner);
    stepGame(game, keys(), dt);
  }
  return game.players[1]!.grounded ? game : null;
};

/** Side the victim stands on (+1 right of the level's middle): the headbutt pushes that way. */
const edgeSide = (game: KnockGame): number => {
  const { bounds } = game.arena.level;
  return Math.sign(game.players[1]!.x - (bounds.x + bounds.w / 2)) || 1;
};

/** Puts the attacker 70 units on the middle side, level with the victim, facing it. */
const lineUpHeadbutt = (game: KnockGame, side: number): void => {
  const victim = game.players[1]!;
  Object.assign(game.players[0]!, { x: victim.x - side * 70, y: victim.y, vx: 0, vy: 0 });
};

const headbuttKeys = (side: number) => keys(side > 0 ? "KeyD" : "KeyA", "KeyF");

const victimEliminatedBy = (game: KnockGame): string | null => {
  const event = game.combat.events.find((e) => e.type === "playerEliminated" && e.victimSlot === 1);
  return event?.type === "playerEliminated" ? event.cause : null;
};

/** Steps the victim must stand still (not moved at all) to count as settled: 0.25 s. */
const SETTLED_STEPS = Math.round(0.25 / dt);

/**
 * Furthest the victim got sideways in 3.5 s, or null when it left the map. A victim that stood
 * still for `SETTLED_STEPS` after the attack's first second has stopped for good (nothing in
 * these levels moves a resting blob except a moving part, which keeps it moving), so the sweep
 * stops there: the sweep over every shipped spawn stays inside the test timeout as levels are added.
 */
function carryAfter(game: KnockGame, attack: (step: number) => void): number | null {
  const victim = game.players[1]!;
  const startX = victim.x;
  let carry = 0;
  let still = 0;
  for (let i = 0; i < 3.5 / dt; i += 1) {
    const before = { x: victim.x, y: victim.y };
    attack(i);
    if (victimEliminatedBy(game)) return null;
    carry = Math.max(carry, Math.abs(victim.x - startX));
    still = victim.x === before.x && victim.y === before.y ? still + 1 : 0;
    if (i * dt > 1 && still >= SETTLED_STEPS) break;
  }
  return carry;
}

function carryOfOneHeadbutt(game: KnockGame): number | null {
  const side = edgeSide(game);
  lineUpHeadbutt(game, side);
  return carryAfter(game, (i) =>
    stepGame(game, i < DIVE_HOLD_STEPS ? headbuttKeys(side) : keys(), dt)
  );
}

/** A rocket from player 1 flying level into the victim's middle, 40 units out. */
function carryOfOneDirectRocket(game: KnockGame): number | null {
  const side = edgeSide(game);
  const victim = game.players[1]!;
  game.combat.rockets.push({
    id: game.combat.nextEntityId++,
    kind: "rocket",
    targetId: null,
    ownerSlot: 0,
    ownerId: "p0",
    x: victim.x - side * 40,
    y: victim.y - hurtHeight(victim) / 2,
    dirX: side,
    dirY: 0,
    age: 0,
  });
  const { bounds } = game.arena.level;
  return carryAfter(game, () => {
    Object.assign(game.players[0]!, { x: bounds.x + 10, y: bounds.y + 10, vx: 0, vy: 0 });
    stepGame(game, keys(), dt);
  });
}

/** Flat levels only: the sweep lines the attacker up and measures the push along the page. */
const everySpawn = (): { level: LevelDefinition; index: number }[] =>
  SHIPPED_LEVELS.filter(({ gravitySources }) => !gravitySources?.length).flatMap((level) =>
    level.spawns.map((_, index) => ({ level, index }))
  );

describe("gameSim — headbutt vs direct rocket on the shipped levels (bash-matches-rocket lap)", () => {
  it("should push a standing blob as far as a direct rocket hit does when a headbutt hits it", () => {
    const outcomes = everySpawn().flatMap(({ level, index }) => {
      const bashed = standOnSpawn(level, index);
      const shot = standOnSpawn(level, index);
      if (!bashed || !shot) return [];
      return [{ bash: carryOfOneHeadbutt(bashed), rocket: carryOfOneDirectRocket(shot) }];
    });
    const offMap = (pick: "bash" | "rocket"): number =>
      outcomes.filter((o) => o[pick] === null).length;
    const onMap = outcomes.filter((o) => o.bash !== null && o.rocket !== null);
    const average = (pick: "bash" | "rocket"): number =>
      onMap.reduce((sum, o) => sum + (o[pick] ?? 0), 0) / onMap.length;
    // Same spawns off the map, same slide (before: the bash ≈ 65 units at dive.hitPushScale 0.2).
    expect(outcomes.map((o) => o.bash === null)).toEqual(outcomes.map((o) => o.rocket === null));
    expect(offMap("bash")).toBe(offMap("rocket"));
    expect(average("bash")).toBeGreaterThan(average("rocket") * 0.95);
    expect(average("bash")).toBeLessThan(average("rocket") * 1.05);
  });
});

/** Seeded uniform [0, 1) (LCG), so a failing fuzz case replays. */
function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

type FuzzMotion = NonNullable<LevelDefinition["movers"]>[number]["motion"];

/** A random part (slide, spin or swing; thin to thick, slow to fast) by a wall under a ceiling. */
function fuzzMoverLevel(random: () => number): LevelDefinition {
  const w = 16 + random() * 160;
  const h = 6 + random() * 70;
  const cx = 200 + random() * 300;
  const cy = 180 + random() * 120;
  const periodS = 1 + random() * 3;
  const kinds = ["slide", "spin", "swing"] as const;
  const kind = kinds[Math.floor(random() * kinds.length)]!;
  const motion: FuzzMotion =
    kind === "slide"
      ? {
          kind,
          offset: { x: (random() - 0.5) * 360, y: (random() - 0.5) * 240 },
          periodS,
          phase: 0,
        }
      : kind === "spin"
        ? { kind, direction: 1, periodS, phase: 0 }
        : { kind, degrees: 30 + random() * 150, direction: -1, periodS, phase: 0 };
  const stoneRect = (x: number, y: number, size: { w: number; h: number }) =>
    ({ shape: { type: "rect", x, y, ...size }, materialId: "stone" }) as const;
  return {
    ...level,
    formatVersion: 2,
    terrain: [
      ...level.terrain,
      stoneRect(520 + random() * 80, 120, { w: 32, h: 200 }),
      stoneRect(60, 90 + random() * 50, { w: 680, h: 16 }),
      stoneRect(cx - w / 2, cy - h / 2, { w, h }),
    ],
    spawns: [
      { x: 150 + random() * 150, y: 320 },
      { x: 300 + random() * 200, y: 320 },
    ],
    movers: [
      {
        motion,
        pivot: kind === "slide" ? { x: cx, y: cy } : { x: cx - w / 2 + random() * w, y: cy },
        terrainIndices: [3],
      },
    ],
  };
}

const FUZZ_KEYS = [
  ["KeyA", "KeyD", "KeyW", "Space", "KeyS"],
  ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"],
];

/** Overlap the controller's own ground moves can leave (launching off a part's edge); the next step's escape absorbs it. */
const CONTACT_NOISE = 1;

/** How far the escape has to move the player (0 when free; Infinity when trapped). */
function stuckDepth(player: PlayerState, terrain: TerrainGrid): number {
  const copy = structuredClone(player);
  const minScale = DEFAULT_GAME_TUNABLES.player.crushGapFraction;
  const result = escapeSolid(copy, terrain, { minScale });
  if (result === "trapped") return Infinity;
  return Math.hypot(copy.x - player.x, copy.y - player.y);
}

describe("gameSim — never stuck in solid (owner, never-stuck)", () => {
  // Ground truth: the owner's report — a moving part pushed a blob against something and it ended
  // stuck inside the part. Invariant: no player in play ever ends a step inside solid deeper than
  // contact noise, whatever the parts and the inputs do.
  it("should leave no player in play inside terrain or a part when parts push them around", () => {
    const stuck: string[] = [];
    for (let seed = 1; seed <= 60; seed += 1) {
      const random = seededRandom(seed);
      const state = createGameState({
        level: fuzzMoverLevel(random),
        tunables: DEFAULT_GAME_TUNABLES,
      });
      let inputs = keys();
      for (let step = 0; step < 360; step += 1) {
        if (step % 20 === 0) {
          inputs = keys(...FUZZ_KEYS.flatMap((pool) => pool.filter(() => random() < 0.35)));
        }
        stepGame(state, inputs, dt);
        for (const player of playersInPlay(state)) {
          const depth = stuckDepth(player, state.arena.terrain);
          if (depth > CONTACT_NOISE) stuck.push(`seed ${seed} step ${step} ${player.id} ${depth}`);
        }
      }
    }
    expect(stuck).toEqual([]);
  });

  /** A still block (a part with a 30 s spin, so it barely turns) at x 300–380, y 260–320. */
  const blockLevel = (): LevelDefinition => ({
    ...level,
    formatVersion: 2,
    terrain: [
      ...level.terrain,
      { shape: { type: "rect", x: 300, y: 260, w: 80, h: 60 }, materialId: "stone" },
    ],
    movers: [
      {
        motion: { kind: "spin", periodS: 30, phase: 0, direction: 1 },
        pivot: { x: 340, y: 290 },
        terrainIndices: [1],
      },
    ],
  });

  it("should move a player a part left half inside it out to the nearest free side", () => {
    const state = stepGame(
      createGameState({ level: blockLevel(), tunables: DEFAULT_GAME_TUNABLES }),
      keys(),
      dt
    );
    const player = state.players[0]!;
    // Feet on the floor, the body's right half inside the block's left face.
    player.x = 300;
    player.y = 320;
    stepGame(state, keys(), dt);
    expect(state.combat.fighters.get(player.id)?.eliminated).toBe(false);
    expect(stuckDepth(player, state.arena.terrain)).toBe(0);
    expect(player.x).toBeLessThan(300 - 13);
    // And it walks away on its own.
    stepFor(state, 0.3, keys("KeyA"));
    expect(player.x).toBeLessThan(270);
  });

  it("should crush a player with no free spot within a body width", () => {
    const state = stepGame(
      createGameState({ level: blockLevel(), tunables: DEFAULT_GAME_TUNABLES }),
      keys(),
      dt
    );
    const player = state.players[0]!;
    // Deep inside the block: the nearest free spot is more than a body width away.
    player.x = 340;
    player.y = 306;
    stepGame(state, keys(), dt);
    expect(state.combat.events).toContainEqual(
      expect.objectContaining({ type: "playerEliminated", victimSlot: 0, cause: "crush" })
    );
  });
});

describe("gameSim — respawn on purpose (owner, never-stuck)", () => {
  const hold = DEFAULT_GAME_TUNABLES.match.selfRespawnHoldSeconds;

  it("should respawn a player who holds the respawn button for the full hold, as a fall", () => {
    const state = stepGame(newGame(), keys(), dt);
    const player = state.players[0]!;
    stepFor(state, hold + 2 * dt, keys("KeyQ"));
    expect(state.combat.events).toContainEqual(
      expect.objectContaining({ type: "playerEliminated", victimSlot: 0, cause: "self" })
    );
    // Nobody hit it: it costs the fall penalty, like falling off alone (match-rules D1).
    expect(state.rules.scores[0]).toBe(-DEFAULT_GAME_TUNABLES.match.scoring.fallPenalty);
    expect(player.respawnHoldSeconds).toBe(0);
  });

  it("should do nothing when the respawn button is let go before the hold is full", () => {
    const state = stepGame(newGame(), keys(), dt);
    stepFor(state, hold * 0.8, keys("Backspace"));
    stepFor(state, dt, keys());
    stepFor(state, hold * 0.8, keys("Backspace"));
    const eliminated = state.combat.events.some((event) => event.type === "playerEliminated");
    expect(eliminated).toBe(false);
    expect(state.players[1]!.respawnHoldSeconds).toBeGreaterThan(0);
  });

  it("should credit a recent hitter with the kill when a hit player respawns on purpose", () => {
    const state = stepGame(newGame(), keys(), dt);
    const fighter = state.combat.fighters.get("p0")!;
    fighter.lastHitBySlot = 1;
    fighter.lastHitAt = state.timeSeconds;
    stepFor(state, hold + 2 * dt, keys("KeyQ"));
    expect(state.rules.scores[1]).toBe(DEFAULT_GAME_TUNABLES.match.scoring.kill);
    expect(state.rules.scores[0]).toBe(0);
  });
});

describe("gameSim — physics objects", () => {
  const ballLevel: LevelDefinition = {
    ...level,
    settings: { ...level.settings, cellSize: 4 },
    objects: [
      {
        kind: "ball",
        variant: "beach",
        box: { x: 376, y: 272, w: 48, h: 48 },
        seed: 1,
        terrainIndices: [],
      },
    ],
  };
  const newBallGame = () => createGameState({ level: ballLevel, tunables: DEFAULT_GAME_TUNABLES });

  it("should import and run the Beach Court level with its four balls in play when the match runs", () => {
    const text = readFileSync(path.join(process.cwd(), "public/levels/beach-court.html"), "utf8");
    const parsed = parseLevelFile(text);
    if (!parsed.ok) throw new Error("beach-court did not import");
    expect(parsed.warnings).toEqual([]);
    const state = createGameState({ level: parsed.level, tunables: DEFAULT_GAME_TUNABLES });
    stepFor(state, 3);
    expect(state.physicsObjects.objects).toHaveLength(4);
    expect(state.physicsObjects.objects.every((ball) => ball.goneUntil === null)).toBe(true);
    // The ramp ball rolled down off its ramp; the riding ball still rides the platform's height.
    const [ramp, , , riding] = state.physicsObjects.objects;
    expect(ramp!.x).toBeGreaterThan(300);
    expect(riding!.y).toBeLessThan(560);
  });

  it("should run the Ball Playground with all 26 balls and 3 karts in play and half the balls asleep when left alone", () => {
    const text = readFileSync(
      path.join(process.cwd(), "public/levels/ball-playground.html"),
      "utf8"
    );
    const parsed = parseLevelFile(text);
    if (!parsed.ok) throw new Error("ball-playground did not import");
    expect(parsed.warnings).toEqual([]);
    const state = createGameState({ level: parsed.level, tunables: DEFAULT_GAME_TUNABLES });
    stepFor(state, 4);
    const balls = state.physicsObjects.objects.filter((object) => object.kind === "ball");
    expect(balls).toHaveLength(26);
    expect(state.karts.karts).toHaveLength(3);
    // None placed inside terrain or another ball (that would pop it), none fell out.
    expect(state.physicsObjects.moments.filter((moment) => moment.kind === "pop")).toEqual([]);
    expect(state.physicsObjects.objects.every((object) => object.goneUntil === null)).toBe(true);
    // Resting balls sleep (the riding ones and those still rolling or rocking stay awake).
    expect(balls.filter((ball) => ball.sleepShape !== null).length).toBeGreaterThanOrEqual(13);
  });

  it("should spawn the level's ball and keep it resting on the floor when the match runs", () => {
    const state = stepFor(newBallGame(), 1);
    expect(state.physicsObjects.objects).toHaveLength(1);
    expect(state.physicsObjects.objects[0]).toMatchObject({ goneUntil: null, grounded: true });
    expect(state.physicsObjects.objects[0]!.y).toBeCloseTo(296, 0);
  });

  it("should explode a rocket on the ball and knock the ball away when the rocket reaches it", () => {
    const state = stepGame(newBallGame(), keys(), dt);
    state.combat.rockets.push({
      id: 99,
      kind: "rocket",
      targetId: null,
      ownerSlot: 1,
      ownerId: "p1",
      x: 300,
      y: 296,
      dirX: 1,
      dirY: 0,
      age: 0.1,
    });
    stepFor(state, 0.2);
    expect(state.combat.events).toContainEqual(expect.objectContaining({ type: "explosion" }));
    const explosion = state.combat.events.find((event) => event.type === "explosion");
    expect(explosion && "x" in explosion ? explosion.x : 0).toBeLessThan(400);
    expect(state.physicsObjects.objects[0]!.x).toBeGreaterThan(400);
  });
});

const pitLevel: LevelDefinition = {
  ...level,
  settings: { ...level.settings, cellSize: 4 },
  terrain: [
    { shape: { type: "rect", x: 0, y: 320, w: 800, h: 32 }, materialId: "stone" },
    { shape: { type: "rect", x: 300, y: 256, w: 64, h: 64 }, materialId: "stone" },
    { shape: { type: "rect", x: 436, y: 256, w: 64, h: 64 }, materialId: "stone" },
  ],
  objects: [
    {
      kind: "ball",
      variant: "beach",
      box: { x: 368, y: 256, w: 64, h: 64 },
      seed: 1,
      terrainIndices: [],
    },
  ],
};
const JUMP = ["Space"];

/**
 * A blob resting on a ball stands on it for a jump (ball-standing). The pit's sides hold the ball
 * (64 wide in a 72-wide pit), so it cannot roll away under the blob.
 */
describe("gameSim — standing on a physics object", () => {
  /** Player 1 dropped onto the ball's top and settled there. */
  const onBall = () => {
    const state = createGameState({ level: pitLevel, tunables: DEFAULT_GAME_TUNABLES });
    stepFor(state, 0.1);
    const p = state.players[0]!;
    Object.assign(p, { x: 400, y: 250, vx: 0, vy: 0 });
    stepFor(state, 2);
    return { state, p, ball: state.physicsObjects.objects[0]! };
  };

  it("should jump once per press when a blob resting on a ball presses jump 12 times", () => {
    for (let press = 1; press <= 12; press += 1) {
      const { state, p } = onBall();
      expect(p.grounded).toBe(false);
      // Every round rests a little longer, so no lucky moment decides it.
      stepFor(state, press * 0.03);
      const rested = p.y;
      stepFor(state, 0.3, keys(...JUMP));
      expect(p.jumpCount).toBe(1);
      expect(rested - p.y).toBeGreaterThan(100);
      // Let go and press again on the way up: no second jump in the air.
      stepFor(state, 0.05);
      stepFor(state, 0.05, keys(...JUMP));
      expect(p.jumpCount).toBe(1);
    }
  });

  it("should not count as standing when the blob leans on the ball from the side", () => {
    const { state, p, ball } = onBall();
    // Hung beside the ball, high enough to be off the ground, pushing into it.
    Object.assign(ball, { x: 400, y: 100, vx: 0, vy: 0 });
    Object.assign(p, { x: ball.x - ball.radius - p.width / 2 + 1, y: 114, vx: 0, vy: 0 });
    p.coyoteTimer = 0;
    stepGame(state, keys("KeyD"), dt);
    expect(p.coyoteTimer).toBe(0);
    stepGame(state, keys("KeyD", ...JUMP), dt);
    expect(p.jumpCount).toBe(0);
  });

  it("should not count as standing when the ball lies on top of the blob in the air", () => {
    const { state, p, ball } = onBall();
    Object.assign(ball, { x: 400, y: 100, vx: 0, vy: 0 });
    Object.assign(p, { x: 400, y: ball.y + ball.radius + p.height - 1, vx: 0, vy: 0 });
    p.coyoteTimer = 0;
    stepGame(state, keys(), dt);
    expect(p.coyoteTimer).toBe(0);
  });

  it("should not count as standing while the blob bounces off the ball", () => {
    const { state, p, ball } = onBall();
    Object.assign(p, { y: ball.y - ball.radius + 1, vy: 600 });
    p.coyoteTimer = 0;
    stepGame(state, keys(), dt);
    expect(p.vy).toBeLessThan(ball.vy);
    expect(p.coyoteTimer).toBe(0);
  });

  it("should keep a spent headbutt spent and not count a landing while the blob rests on the ball", () => {
    const { state, p } = onBall();
    const landed = p.landCount;
    state.dive.motions[p.id]!.charged = false;
    stepFor(state, 1);
    expect(state.dive.motions[p.id]!.charged).toBe(false);
    expect(p.landCount).toBe(landed);
    expect(p.grounded).toBe(false);
  });
});

/** Held between things, off the ground, with nothing left to press but jump (ball-wedge). */
describe("gameSim — a blob wedged beside a ball", () => {
  /** A ball of radius 24 resting on the floor at `x`. */
  const smallBall = (x: number): NonNullable<LevelDefinition["objects"]>[number] => ({
    kind: "ball",
    variant: "beach",
    box: { x: x - 24, y: 272, w: 48, h: 48 },
    seed: 1,
    terrainIndices: [],
  });
  const block = (x: number, y: number, w: number): LevelDefinition["terrain"][number] => ({
    shape: { type: "rect", x, y, w, h: 320 - y },
    materialId: "stone",
  });

  /** Player 1 let down at `at` with its headbutt spent, between what `terrain` and `balls` leave. */
  const wedged = (
    balls: readonly number[],
    walls: readonly LevelDefinition["terrain"][number][],
    at: { x: number; y: number }
  ) => {
    const held: LevelDefinition = {
      ...pitLevel,
      terrain: [pitLevel.terrain[0]!, ...walls],
      objects: balls.map(smallBall),
    };
    const state = createGameState({ level: held, tunables: DEFAULT_GAME_TUNABLES });
    stepFor(state, 0.1);
    const p = state.players[0]!;
    Object.assign(p, { ...at, vx: 0, vy: 0 });
    state.dive.motions[p.id]!.charged = false;
    stepFor(state, 2);
    return { state, p };
  };

  /** Two balls 65 apart, kept there by the pit's sides: the gap the bot soak found blobs held in. */
  const betweenBalls = () =>
    wedged([368, 433], [block(280, 256, 64), block(457, 256, 64)], { x: 400.5, y: 285 });

  it("should jump when two balls hold the blob from both sides with its headbutt spent", () => {
    const { state, p } = betweenBalls();
    expect(p.grounded).toBe(false);
    const rested = p.y;
    expect(rested).toBeLessThan(300);
    stepFor(state, 0.3, keys(...JUMP));
    expect(p.jumpCount).toBe(1);
    expect(rested - p.y).toBeGreaterThan(100);
  });

  it("should get out with a jump press when a ball holds the blob against a wall", () => {
    const { state, p } = wedged([416], [block(300, 100, 64), block(440, 256, 64)], {
      x: 379,
      y: 285,
    });
    const rested = p.y;
    stepFor(state, 0.3, keys(...JUMP));
    expect(rested - p.y).toBeGreaterThan(60);
  });

  it("should get out with a jump press when a ball holds the blob against a floor edge", () => {
    const { state, p } = wedged([430], [block(300, 290, 84), block(454, 256, 64)], {
      x: 396,
      y: 280,
    });
    const rested = p.y;
    stepFor(state, 0.3, keys(...JUMP));
    expect(rested - p.y).toBeGreaterThan(60);
  });

  it("should not count as standing when the blob falls past two balls and brushes both", () => {
    const { state, p } = betweenBalls();
    const [left, right] = state.physicsObjects.objects;
    const aside = left!.radius + p.width / 2 - 0.5;
    Object.assign(left!, { x: 400 - aside, y: 60, vx: 0, vy: 0 });
    Object.assign(right!, { x: 400 + aside, y: 60, vx: 0, vy: 0 });
    Object.assign(p, { x: 400, y: 72, vx: 0, vy: 500, coyoteTimer: 0 });
    stepGame(state, keys(), dt);
    expect(p.coyoteTimer).toBe(0);
  });

  it("should not count as standing while the blob bounces up off both balls", () => {
    const { state, p } = betweenBalls();
    Object.assign(p, { y: p.y - 60, vy: 700, coyoteTimer: 0 });
    for (let i = 0; i < 60 && p.vy > 0; i += 1) stepGame(state, keys(), dt);
    expect(p.vy).toBeLessThan(0);
    expect(p.coyoteTimer).toBe(0);
  });
});

// A 64 × 32 go-kart resting on the floor (top y = 320), middle x = 408; p0 spawns at x 100.
const kartLevel: LevelDefinition = {
  ...level,
  settings: { ...level.settings, cellSize: 4 },
  worldSize: { w: 1600, h: 400 },
  terrain: [{ shape: { type: "rect", x: 0, y: 320, w: 1600, h: 32 }, materialId: "stone" }],
  spawns: [
    { x: 100, y: 300 },
    { x: 700, y: 300 },
  ],
  bounds: { x: -100, y: -100, w: 1800, h: 600 },
  objects: [
    {
      kind: "kart",
      variant: "go-kart",
      box: { x: 376, y: 288, w: 64, h: 32 },
      seed: 1,
      terrainIndices: [],
    },
  ],
};
const newKartGame = () => {
  const state = createGameState({ level: kartLevel, tunables: DEFAULT_GAME_TUNABLES });
  stepFor(state, 0.5);
  return state;
};
const player = (state: ReturnType<typeof createGameState>, id: string): PlayerState =>
  state.players.find((candidate) => candidate.id === id)!;
/** Puts p0 on the floor just left of the kart and presses down once. */
const boardKart = (state: ReturnType<typeof createGameState>) => {
  const p0 = player(state, "p0");
  Object.assign(p0, { x: 362, y: 320, vx: 0, vy: 0 });
  stepFor(state, 0.1);
  stepGame(state, keys("KeyS"), dt);
  stepGame(state, keys(), dt);
  return p0;
};
const kartHits = (state: ReturnType<typeof createGameState>) =>
  state.combat.events.filter((event) => event.type === "playerHit" && event.source === "kart");

describe("gameSim — karts", () => {
  it("should rest the kart's two wheels on the floor with the chassis above them when the match runs", () => {
    const state = newKartGame();
    const [kart] = state.karts.karts;
    expect(kart!.wheels).toHaveLength(2);
    for (const wheel of kart!.wheels) {
      expect(wheel).toMatchObject({ goneUntil: null, grounded: true });
      expect(wheel.y).toBeCloseTo(312, 0);
    }
    expect(state.physicsObjects.objects.every((object) => object.kind === "kart")).toBe(true);
  });

  it("should seat a blob that touches the kart and presses down, and drive it right while D is held", () => {
    const state = newKartGame();
    const p0 = boardKart(state);
    const [kart] = state.karts.karts;
    expect(kart!.driverId).toBe("p0");
    expect(p0.crouching).toBe(false);
    const startX = kart!.wheels[0].x;
    stepFor(state, 0.8, keys("KeyD"));
    expect(kart!.wheels[0].x).toBeGreaterThan(startX + 150);
    // The driver rides on the seat, inside the tub above the wheels.
    expect(Math.abs(p0.x - (kart!.wheels[0].x + kart!.wheels[1].x) / 2)).toBeLessThan(20);
    expect(p0.y).toBeLessThan(kart!.wheels[0].y);
  });

  it("should put the driver out beside the kart, free of terrain, on the next fresh press of down", () => {
    const state = newKartGame();
    const p0 = boardKart(state);
    stepGame(state, keys("KeyS"), dt);
    expect(state.karts.karts[0]!.driverId).toBeNull();
    expect(escapeSolid(p0, state.arena.terrain, { minScale: 1 })).toBe("free");
    const kartMid = (state.karts.karts[0]!.wheels[0].x + state.karts.karts[0]!.wheels[1].x) / 2;
    expect(Math.abs(p0.x - kartMid)).toBeGreaterThan(40);
    // Holding down afterwards crouches on foot and does not get back in.
    stepFor(state, 0.3, keys("KeyS"));
    expect(state.karts.karts[0]!.driverId).toBeNull();
  });

  it("should hop the kart when its driver presses jump", () => {
    const state = newKartGame();
    boardKart(state);
    stepGame(state, keys("KeyW"), dt);
    const [kart] = state.karts.karts;
    expect(kart!.wheels.every((wheel) => wheel.vy < -300)).toBe(true);
    expect(state.physicsObjects.moments.some((moment) => moment.kind === "hop")).toBe(true);
  });
});

describe("gameSim — kart hits, riders and whole-object state", () => {
  it("should hit a blob for one chunk when the driven kart runs into it fast, and never its driver", () => {
    const state = newKartGame();
    const p0 = boardKart(state);
    const p1 = player(state, "p1");
    Object.assign(p1, { x: 760, y: 320, vx: 0, vy: 0 });
    const before = state.combat.fighters.get("p1")!.health;
    stepFor(state, 1.2, keys("KeyD"));
    const hits = kartHits(state);
    expect(hits.length).toBeGreaterThanOrEqual(1);
    expect(hits[0]).toMatchObject({ victimSlot: 1, byPlayerSlot: 0, kind: "contact" });
    expect(state.combat.fighters.get("p1")!.health).toBeLessThan(before);
    expect(hits.some((hit) => hit.type === "playerHit" && hit.victimSlot === p0.slot)).toBe(false);
  });

  it("should push but not hurt a blob that walks into a parked kart", () => {
    const state = newKartGame();
    const p0 = player(state, "p0");
    Object.assign(p0, { x: 320, y: 320, vx: 0, vy: 0 });
    stepFor(state, 1, keys("KeyD"));
    expect(kartHits(state)).toEqual([]);
    expect(state.karts.karts[0]!.wheels[0].x).toBeGreaterThan(388);
  });

  it("should let a blob stand on top of the kart instead of falling through it", () => {
    const state = newKartGame();
    const p1 = player(state, "p1");
    Object.assign(p1, { x: 408, y: 280, vx: 0, vy: 0 });
    stepFor(state, 0.6);
    expect(p1.y).toBeLessThan(300);
  });

  it("should burn the whole kart and put its driver out when one wheel catches fire", () => {
    const state = newKartGame();
    boardKart(state);
    const [kart] = state.karts.karts;
    kart!.wheels[0].state = { kind: "burning", since: state.timeSeconds, bySlot: null };
    stepGame(state, keys(), dt);
    expect(kart!.wheels.map((wheel) => wheel.state.kind)).toEqual(["burning", "burning"]);
    expect(kart!.driverId).toBeNull();
  });

  it("should put the driver out and pop the whole kart when it leaves the arena, then bring it back at its spot", () => {
    const state = newKartGame();
    boardKart(state);
    const [kart] = state.karts.karts;
    for (const wheel of kart!.wheels) wheel.y = 5000;
    stepGame(state, keys(), dt);
    expect(kart!.driverId).toBeNull();
    expect(kart!.wheels.every((wheel) => wheel.goneUntil !== null)).toBe(true);
    stepFor(state, DEFAULT_GAME_TUNABLES.physicsObjects.respawnSeconds + 0.2);
    expect(kart!.wheels.every((wheel) => wheel.goneUntil === null)).toBe(true);
    expect((kart!.wheels[0].x + kart!.wheels[1].x) / 2).toBeCloseTo(408, -1);
  });
});

/**
 * Acceptance test of the bomb-survival-level lap (BRIEF.md § Success check): on a survival level
 * bombs fall from the sky and crater the ground, each player has `match.survival.lives` lives, a
 * player whose last life is spent stays out, and the last blob standing ends the round on top by
 * seconds survived (bomb-survival-level D4, D8–D10).
 */
describe("gameSim — crouching under a bomb from the sky (crouch-and-freeze-credit D1)", () => {
  it("should take a heart from a crouching blob when a bomb falls on it", () => {
    const state = createGameState({
      level: { ...level, settings: { ...level.settings, roundRule: "survival" } },
      tunables: {
        ...DEFAULT_GAME_TUNABLES,
        // No bombs but the one below.
        bombs: { ...DEFAULT_GAME_TUNABLES.bombs, firstWaveDelaySeconds: 600 },
      },
    });
    stepFor(state, 3, keys("KeyS"));
    const player = state.players[0]!;
    expect(player.crouching).toBe(true);
    const at = { x: player.x, y: player.y - 150, vy: 0, spawnedAt: state.timeSeconds };
    state.bombs!.list.push({ id: 999, ...at });
    stepFor(state, 1, keys("KeyS"));
    expect(state.bombs!.detonationCount).toBe(1);
    const { maxHealth } = DEFAULT_GAME_TUNABLES.combat;
    expect(state.combat.fighters.get("p0")!.health).toBe(maxHealth - 1);
  });
});

/** Owner, crouch-and-freeze-credit D2: a freeze counts for a later fall, a shove does not. */
describe("gameSim — who gets a fall after a freeze", () => {
  const { ice, combat, match } = DEFAULT_GAME_TUNABLES;
  const VICTIM = 0;
  const FREEZER = 1;
  const three = (runRight = false) =>
    keys().map((input, slot) =>
      slot === 2 ? { ...input, connected: true, moveX: runRight ? 1 : 0 } : input
    );
  const run = (state: ReturnType<typeof createGameState>, seconds: number) =>
    stepFor(state, seconds, three());
  /** Three blobs past spawn protection; the freezer's ray has been on the victim for `seconds`. */
  const chilled = (seconds: number) => {
    const state = run(newGame(), 3);
    chillBlob(state.ice, state.players[VICTIM]!, {
      bySlot: FREEZER,
      now: state.timeSeconds,
      dt: seconds,
      terrain: state.arena.terrain,
      tunables: state.tunables,
    });
    return state;
  };
  const frozen = () => {
    const state = chilled(ice.blob.freezeSeconds);
    run(state, 2 * dt);
    expect(isFrozen(state.ice, state.players[VICTIM]!)).toBe(true);
    return state;
  };
  const scoresAfterFall = (state: ReturnType<typeof createGameState>) => {
    state.players[VICTIM]!.y = 2000;
    run(state, 2 * dt);
    return state.rules.scores.slice(0, 3);
  };
  const { kill, fallPenalty } = match.scoring;

  it("should score for the freezer when the frozen blob falls off", () => {
    expect(scoresAfterFall(frozen())).toEqual([0, kill, 0]);
  });

  it("should count the credit window from the end of the block when the blob falls later", () => {
    const fallAfter = (sinceFree: number) => {
      const state = frozen();
      run(state, ice.blob.frozenSeconds);
      expect(isFrozen(state.ice, state.players[VICTIM]!)).toBe(false);
      run(state, sinceFree);
      return scoresAfterFall(state);
    };
    expect(fallAfter(combat.killCreditSeconds - 0.2)).toEqual([0, kill, 0]);
    expect(fallAfter(combat.killCreditSeconds + 0.2)).toEqual([-fallPenalty, 0, 0]);
  });

  it("should score for nobody when the blob was only chilled before it fell", () => {
    const state = chilled(ice.blob.freezeSeconds / 2);
    run(state, 2 * dt);
    expect(isIced(state.ice, state.players[VICTIM]!)).toBe(true);
    expect(scoresAfterFall(state)).toEqual([-fallPenalty, 0, 0]);
  });

  /** Player 2 runs into the victim near the right edge until it is over it; returns the scores. */
  const shoveOff = (state: ReturnType<typeof createGameState>) => {
    const [victim, , shover] = state.players;
    Object.assign(victim!, { x: 790, y: 320, vx: 0, vy: 0 });
    Object.assign(shover!, { x: 710, y: 320, vx: 300, vy: 0 });
    for (let t = 0; t < 2 && state.rules.scores.every((score) => score === 0); t += dt)
      stepGame(state, three(true), dt);
    expect(victim!.x).toBeGreaterThan(800);
    expect(state.combat.fighters.get("p0")!.eliminated).toBe(true);
    return state.rules.scores.slice(0, 3);
  };

  it("should score for the freezer when a third player shoves the frozen blob off", () => {
    expect(shoveOff(frozen())).toEqual([0, kill, 0]);
  });

  it.each(["rocket", "headbutt"] as const)(
    "should score for the attacker when a %s knocks a crouching blob off the map",
    (attack) => {
      const state = run(newGame(), 3);
      const [victim, attacker] = state.players;
      Object.assign(victim!, { x: 785, y: 320, vx: 0, vy: 0 });
      Object.assign(attacker!, { x: 735, y: 320, vx: 0, vy: 0, facing: 1 });
      if (attack === "rocket")
        state.combat.fighters.get("p1")!.weapon = { itemId: "rocket-launcher", ammo: 1 };
      const inputs = (fire: boolean) =>
        three().map((input, slot) => {
          if (slot === VICTIM) return { ...input, crouch: true };
          return slot === FREEZER ? { ...input, aimX: 1, aimY: 0.2, fire } : input;
        });
      stepFor(state, 0.1, inputs(false));
      expect(victim!.crouching).toBe(true);
      const damages: number[] = [];
      for (let t = 0; t < 3 && state.rules.scores[FREEZER] === 0; t += dt) {
        stepGame(state, inputs(t < 0.05), dt);
        for (const event of state.combat.events)
          if (event.type === "playerHit") damages.push(event.damage);
      }
      expect(new Set(damages)).toEqual(new Set([0]));
      expect(state.rules.scores.slice(0, 3)).toEqual([0, kill, 0]);
    }
  );

  it("should score for nobody when a blob nobody hit is shoved off", () => {
    expect(shoveOff(run(newGame(), 3))).toEqual([-fallPenalty, 0, 0]);
  });

  it("should score for the later attacker when someone else hits the blob after the freeze", () => {
    const state = frozen();
    const { combat: fight, players, tunables, timeSeconds } = state;
    applyHit(
      { combat: fight, players, tunables, timeSeconds },
      {
        victimSlot: VICTIM,
        attackerSlot: 2,
        kind: "contact",
        source: "dive",
        contactPoint: { x: 0, y: 0 },
        direction: { x: 1, y: 0 },
      }
    );
    run(state, 0.5);
    expect(scoresAfterFall(state)).toEqual([0, 0, kill]);
  });

  it("should score for the freezer when the freeze comes after someone else's hit", () => {
    const state = run(newGame(), 3);
    Object.assign(state.combat.fighters.get("p0")!, {
      lastHitBySlot: 2,
      lastHitAt: state.timeSeconds,
    });
    chillBlob(state.ice, state.players[VICTIM]!, {
      bySlot: FREEZER,
      now: state.timeSeconds,
      dt: ice.blob.freezeSeconds,
      terrain: state.arena.terrain,
      tunables: state.tunables,
    });
    run(state, 2 * dt);
    expect(scoresAfterFall(state)).toEqual([0, kill, 0]);
  });
});

describe("gameSim — bomb survival (bomb-survival-level)", () => {
  const survivalLevel: LevelDefinition = {
    ...level,
    settings: { ...level.settings, roundRule: "survival" },
    terrain: [
      ...level.terrain,
      { shape: { type: "rect", x: 0, y: 288, w: 800, h: 32 }, materialId: "earth" },
    ],
    spawns: [
      { x: 100, y: 280 },
      { x: 600, y: 280 },
    ],
  };
  const newSurvival = (firstWaveDelaySeconds = DEFAULT_GAME_TUNABLES.bombs.firstWaveDelaySeconds) =>
    createGameState({
      level: survivalLevel,
      tunables: {
        ...DEFAULT_GAME_TUNABLES,
        bombs: { ...DEFAULT_GAME_TUNABLES.bombs, firstWaveDelaySeconds },
      },
    });
  const knockOut = (state: ReturnType<typeof newSurvival>, slot: number) => {
    state.players.find((player) => player.slot === slot)!.y = 2000;
    stepFor(state, respawnDelay + 0.1);
  };

  it("should drop bombs that blast the ground when a survival round runs", () => {
    // Combat prunes its event log, so collect the event types while stepping.
    const state = newSurvival();
    const seen = new Set<string>();
    for (let t = 0; t < 12; t += dt) {
      stepGame(state, keys(), dt);
      for (const event of state.combat.events) seen.add(event.type);
    }
    expect(seen.has("explosion")).toBe(true);
    expect(seen.has("terrainDestroyed")).toBe(true);
  });

  it("should keep a player out and end the round with the last blob standing when its lives are spent", () => {
    // No bombs during the knockouts, so only the knockouts spend lives.
    const state = stepGame(newSurvival(600), keys(), dt);
    const { lives } = DEFAULT_GAME_TUNABLES.match.survival;
    expect(lives).toBe(3);
    for (let life = 0; life < lives; life += 1) knockOut(state, 1);
    expect(state.survival!.out.has(1)).toBe(true);
    expect(playersInPlay(state).map((player) => player.slot)).toEqual([0]);
    expect(state.round.phase).toBe("ended");
    expect(state.round.winners).toEqual([0]);
    expect(state.rules.scores[0]).toBeGreaterThanOrEqual(state.rules.scores[1]!);
  });

  it("should keep a player out when it falls off on its last life in a three-player round", () => {
    const three = keys().map((input, slot) => (slot === 2 ? { ...input, connected: true } : input));
    const state = createGameState({
      level: { ...survivalLevel, spawns: [...survivalLevel.spawns, { x: 350, y: 280 }] },
      tunables: {
        ...DEFAULT_GAME_TUNABLES,
        bombs: { ...DEFAULT_GAME_TUNABLES.bombs, firstWaveDelaySeconds: 600 },
      },
    });
    const run = (seconds: number) => {
      for (let t = 0; t < seconds; t += dt) stepGame(state, three, dt);
    };
    run(dt);
    for (let life = 0; life < DEFAULT_GAME_TUNABLES.match.survival.lives; life += 1) {
      state.players.find((player) => player.slot === 2)!.y = 2000;
      run(respawnDelay + 0.1);
    }
    expect(state.survival!.out.has(2)).toBe(true);
    expect(playersInPlay(state).map((player) => player.slot)).toEqual([0, 1]);
    expect(state.round.phase).toBe("playing");
  });
});

/** Acceptance tests of the fair-credit-respawns lap (BRIEF.md § Success check), on the whole sim. */
describe("gameSim — fair credit and respawns (fair-credit-respawns)", () => {
  const cardboardFloor: LevelDefinition = {
    ...level,
    terrain: [
      ...level.terrain,
      { shape: { type: "rect", x: 0, y: 304, w: 800, h: 16 }, materialId: "cardboard" },
    ],
    spawns: [
      { x: 100, y: 304 },
      { x: 600, y: 304 },
    ],
  };

  it("should credit the torch holder when a rival burns on ground the torch lit", () => {
    const state = stepGame(
      createGameState({ level: cardboardFloor, tunables: DEFAULT_GAME_TUNABLES }),
      keys(),
      dt
    );
    const grid = state.arena.terrain;
    const index = sampleIndexAt(grid, 600, 308);
    ignite(state.fire, grid, { body: 0, index, time: state.timeSeconds, bySlot: 0 });
    let burnt: number | null | undefined;
    for (let t = 0; t < 1.5 && burnt === undefined; t += dt) {
      stepGame(state, keys(), dt);
      const hit = state.combat.events.find((e) => e.type === "playerHit" && e.victimSlot === 1);
      if (hit?.type === "playerHit") burnt = hit.byPlayerSlot;
    }
    expect(burnt).toBe(0);
  });

  it("should respawn on remaining ground when the farthest spawn is above a hole", () => {
    // The far right spawn is the farthest from the opponent at x = 100, but its floor is gone.
    const state = stepGame(
      createGameState({
        level: {
          ...level,
          terrain: [{ shape: { type: "rect", x: 0, y: 320, w: 500, h: 32 }, materialId: "stone" }],
          spawns: [
            { x: 100, y: 320 },
            { x: 400, y: 320 },
            { x: 700, y: 320 },
          ],
        },
        tunables: DEFAULT_GAME_TUNABLES,
      }),
      keys(),
      dt
    );
    state.players[1]!.y = 2000;
    stepFor(state, respawnDelay + 0.05);
    expect(state.players[1]!.x).toBe(400);
  });

  const bombDrops = (roundSeed?: number): number[] => {
    const state = createGameState({
      level: { ...level, settings: { ...level.settings, roundRule: "survival" } },
      tunables: DEFAULT_GAME_TUNABLES,
      roundSeed,
    });
    const xs = new Map<number, number>();
    for (let t = 0; t < 12; t += dt) {
      stepGame(state, keys(), dt);
      for (const bomb of state.bombs!.list) xs.set(bomb.id, bomb.x);
    }
    return [...xs.values()];
  };

  it("should drop bombs at other places when the round seed differs", () => {
    const first = bombDrops(1);
    expect(first.length).toBeGreaterThan(2);
    expect(bombDrops(2)).not.toEqual(first);
  });

  it("should repeat the same bombs when the round seed is the same or left out", () => {
    expect(bombDrops(7)).toEqual(bombDrops(7));
    expect(bombDrops()).toEqual(bombDrops(0));
  });
});

describe("built-in levels — spawns (fair-credit-respawns D4)", () => {
  const files = readdirSync("public/levels").filter((file) => file.endsWith(".html"));

  it.each(files)("should have ground below every spawn of %s when the round starts", (file) => {
    const parsed = parseLevelFile(readFileSync(path.join("public/levels", file), "utf8"));
    if (!parsed.ok) throw new Error(`${file} does not parse`);
    const { arena, tunables } = createGameState({
      level: parsed.level,
      tunables: DEFAULT_GAME_TUNABLES,
    });
    const { terrain, level: built } = arena;
    // Around planets "below" is toward the ground of each spawn, as in the game.
    const ground = { terrain, bounds: built.bounds, world: tunables.world };
    expect(spawnsOverGround(built.spawns, ground)).toEqual(built.spawns);
  });
});

/**
 * Acceptance test of the round-flow lap, the opening (BRIEF.md § Success check): players move
 * before "GO!", nothing hurts them, and the round's clock, scores and bombs wait.
 */
describe("gameSim — Ready, GO! (round-flow D1, D9, D10)", () => {
  const { readySeconds } = DEFAULT_GAME_TUNABLES.match;
  const opening = (settings: Partial<LevelDefinition["settings"]> = {}) =>
    createGameState({
      level: { ...level, settings: { ...level.settings, ...settings } },
      tunables: DEFAULT_GAME_TUNABLES,
      opensReady: true,
    });
  const readyFor = (state: ReturnType<typeof createGameState>) =>
    stepFor(state, readySeconds - state.timeSeconds - 2 * dt);

  it("should hold the clock but let players run until GO when a round opens ready", () => {
    const state = opening();
    stepFor(state, 0.1);
    const startX = state.players[0]!.x;
    stepFor(state, 0.5, keys("KeyD"));
    expect(state.players[0]!.x).toBeGreaterThan(startX + 10);
    const full = state.round.remainingSeconds;
    expect(full).toBe(state.tunables.match.durationSeconds);
    stepFor(state, readySeconds);
    expect(state.round.remainingSeconds).toBeLessThan(full);
  });

  it("should do no damage before GO and full damage after it when a player is hit", () => {
    const state = opening();
    stepFor(state, 0.2);
    const hit = () => {
      const { combat, players, tunables, timeSeconds } = state;
      return applyHit(
        { combat, players, tunables, timeSeconds },
        {
          victimSlot: 1,
          attackerSlot: 0,
          kind: "contact",
          source: "dive",
          contactPoint: { x: 0, y: 0 },
          direction: { x: 1, y: 0 },
        }
      ).landed;
    };
    expect(hit()).toBe(false);
    stepFor(state, readySeconds);
    expect(hit()).toBe(true);
  });

  it("should put a player back on its spawn, unscored, when it falls out before GO", () => {
    const state = opening();
    stepFor(state, 0.1);
    const player = state.players[0]!;
    player.y = state.killZone.y + state.killZone.h + 50;
    stepFor(state, 2 * dt);
    expect(Math.abs(player.y - level.spawns[0]!.y)).toBeLessThan(60);
    readyFor(state);
    expect(state.rules.scores[0]).toBe(0);
    expect(state.combat.events.some((event) => event.type === "playerEliminated")).toBe(false);
  });

  it("should start a player from its spawn when it has no ground under it at GO", () => {
    const state = opening();
    stepFor(state, 0.1);
    readyFor(state);
    const player = state.players[0]!;
    player.x = level.bounds.x - 300;
    stepFor(state, 4 * dt);
    expect(state.timeSeconds).toBeGreaterThan(readySeconds);
    expect(player.x).toBeCloseTo(level.spawns[0]!.x, 0);
  });

  it("should leave a player in its jump when it is high over solid ground at GO", () => {
    const state = opening();
    stepFor(state, 0.1);
    readyFor(state);
    const player = state.players[0]!;
    Object.assign(player, { x: 400, y: 20, grounded: false });
    stepFor(state, 4 * dt);
    expect(state.timeSeconds).toBeGreaterThan(readySeconds);
    expect(player.x).toBeCloseTo(400, 0);
  });

  it("should count bomb waves from GO when a survival round opens ready", () => {
    const state = opening({ roundRule: "survival" });
    const { firstWaveDelaySeconds } = DEFAULT_GAME_TUNABLES.bombs;
    stepFor(state, firstWaveDelaySeconds + readySeconds / 2);
    expect(state.bombs!.wave.number).toBe(0);
    stepFor(state, readySeconds);
    expect(state.bombs!.wave.number).toBe(1);
  });

  it("should play from the first step when a round is made without the opening", () => {
    const state = newGame();
    stepFor(state, 0.1);
    expect(state.round.remainingSeconds).toBeLessThan(state.tunables.match.durationSeconds);
  });
});

describe("a level with planets (planet-gravity)", () => {
  const result = parseLevelFile(readFileSync("public/level-kit/v2/planet-test-level.html", "utf8"));
  if (!result.ok) throw new Error("planet-test-level does not import");
  const { level: withDrain } = result;
  /** The same planets without their drain: every other test is about ground to come down on. */
  const planets: LevelDefinition = {
    ...withDrain,
    gravitySources: withDrain.gravitySources!.filter(({ isDrain }) => !isDrain),
  };

  it("should land every player on its planet, feet toward it, when the round starts", () => {
    const game = createGameState({ level: planets, tunables: DEFAULT_GAME_TUNABLES });
    const nobody = { ...EMPTY_PLAYER_INPUT, connected: true };
    for (let i = 0; i < 120; i += 1) stepGame(game, [nobody, nobody, nobody, nobody], dt);
    expect(game.players.map((player) => player.grounded)).toEqual([true, true, true, true]);
    expect(game.combat.events.filter((event) => event.type === "playerEliminated")).toEqual([]);
    // Player 2 stands on the big planet's left side, player 4 on the small one's right.
    expect(game.players[1]!.down.x).toBeGreaterThan(0.9);
    expect(game.players[3]!.down.x).toBeLessThan(-0.7);
  });

  it("should leave the bottom of the level open when a blob jumps off a planet's underside", () => {
    const game = createGameState({ level: planets, tunables: DEFAULT_GAME_TUNABLES });
    const { bounds } = planets;
    expect(game.killZone.y + game.killZone.h).toBeGreaterThan(bounds.y + bounds.h + 500);
  });

  const nobody = { ...EMPTY_PLAYER_INPUT, connected: true };
  const sources = planets.gravitySources!;
  const drain = withDrain.gravitySources!.find(({ isDrain }) => isDrain)!;

  /** One blob standing on planet `index` at `deg` (0 = its right, 90 = below), and its game. */
  const standOn = (index: number, deg: number, { level = planets } = {}) => {
    const game = createGameState({ level, tunables: DEFAULT_GAME_TUNABLES });
    stepGame(game, [nobody], dt);
    const blob = game.players[0]!;
    const planet = sources[index]!;
    const angle = (deg * Math.PI) / 180;
    const pointAt = (out: number) => ({
      x: planet.x + Math.cos(angle) * out,
      y: planet.y + Math.sin(angle) * out,
    });
    const at = pointAt(planet.radius + 1);
    placePlayer(blob, at, downAt(game.tunables.world, at));
    const step = (steps: number, input: Partial<PlayerInput> = {}): void => {
      for (let i = 0; i < steps; i += 1) stepGame(game, [{ ...nobody, ...input }], dt);
    };
    const angleNow = (): number => {
      const center = bodyCenter(blob);
      return Math.atan2(center.y - planet.y, center.x - planet.x);
    };
    return { game, blob, planet, edge: pointAt(planet.radius), step, angleNow };
  };
  const SIDES = [-90, 0, 90, 180];
  const PLANETS = [0, 1, 2];

  it("should stand still without creeping when a neighbour pulls too", () => {
    for (const index of PLANETS) {
      for (const deg of SIDES) {
        const { blob, step, angleNow } = standOn(index, deg);
        step(30);
        const before = angleNow();
        step(120);
        expect(blob.grounded).toBe(true);
        expect(angleNow()).toBeCloseTo(before, 6);
        expect(Math.abs(blob.groundAngle)).toBeLessThan(0.1);
      }
    }
  });

  /** Steps a game with player 0 on a controller, its stick at `to` degrees on the screen (90 = down). */
  const withStick = ({ game }: ReturnType<typeof standOn>) => {
    const { steer } = createStickSteering();
    return (steps: number, to: number, input: Partial<PlayerInput> = {}): PlayerInput => {
      const stick = { x: Math.cos((to * Math.PI) / 180), y: Math.sin((to * Math.PI) / 180) };
      let last: PlayerInput = nobody;
      for (let i = 0; i < steps; i += 1) {
        const inputs = [{ ...nobody, stick, ...input }];
        const steered = steer("stick", inputs, { bodies: playersInPlay(game), isRound: true });
        last = steered[0]!;
        stepGame(game, steered, dt);
      }
      return last;
    };
  };
  const EIGHT = [0, 45, 90, 135, 180, 225, 270, 315];
  const degreesOff = (a: number, b: number): number =>
    Math.abs(((((a - b) % 360) + 540) % 360) - 180);

  it("should run to where the stick points and stand there without trembling", () => {
    for (const index of PLANETS) {
      for (const to of EIGHT) {
        for (const away of [45, 100, -70, -130]) {
          const at = standOn(index, to + away);
          at.step(20);
          const push = withStick(at);
          push(120 * 3, to);
          const settled = at.angleNow();
          expect(degreesOff((settled * 180) / Math.PI, to)).toBeLessThan(8);
          push(60, to);
          expect(at.blob.grounded).toBe(true);
          expect(at.angleNow()).toBeCloseTo(settled, 6);
          expect(at.blob.crouchCount).toBe(0);
        }
      }
    }
  });

  it("should crouch on every side when the stick is pushed toward the planet", () => {
    for (const deg of EIGHT) {
      const at = standOn(0, deg);
      at.step(20);
      withStick(at)(60, deg + 180);
      expect(at.blob.crouching).toBe(true);
      expect(degreesOff((at.angleNow() * 180) / Math.PI, deg)).toBeLessThan(1);
    }
  });

  it("should climb out of a crater to where the stick points", () => {
    for (const deg of SIDES) {
      const at = standOn(0, deg);
      clearCrater(at.game.arena.terrain, { ...at.edge, reach: 46, shape: "round" });
      at.step(40);
      withStick(at)(120 * 3, deg + 90);
      expect(degreesOff((at.angleNow() * 180) / Math.PI, deg + 90)).toBeLessThan(8);
    }
  });

  it("should end every flight with the stick held within seconds, without a crouch on landing", () => {
    let crossed = 0;
    for (const deg of [-90, -45, 0, 45, 90, 180]) {
      for (const to of [15, 75, 135, 195, 255, 315]) {
        const at = standOn(0, deg);
        const { blob, planet } = at;
        // Pushed toward the planet it would crouch before the jump.
        if (degreesOff(deg + 180, to) < 55) continue;
        at.step(30);
        const push = withStick(at);
        push(12, to);
        let steps = 0;
        while ((steps < 12 || !blob.grounded) && steps < 120 * 6) {
          push(1, to, { jump: true });
          steps += 1;
        }
        expect(blob.grounded).toBe(true);
        push(10, to, { jump: true });
        expect(blob.crouchCount).toBe(0);
        const center = bodyCenter(blob);
        if (Math.hypot(center.x - planet.x, center.y - planet.y) > planet.radius + 60) crossed += 1;
      }
    }
    expect(crossed).toBeGreaterThan(0);
  });

  const HALVES = {
    left: { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD", jump: "Space" },
    right: { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" },
  } as const;
  type Half = keyof typeof HALVES;
  type KeyName = keyof (typeof HALVES)["left"];
  const BOTH: Half[] = ["left", "right"];
  /** The direction keys by where they point, degrees on the screen. */
  const KEYS_TO: Record<number, KeyName[]> = {
    0: ["right"],
    45: ["right", "down"],
    90: ["down"],
    135: ["down", "left"],
    180: ["left"],
    225: ["left", "up"],
    270: ["up"],
    315: ["up", "right"],
  };
  const keysTo = (degrees: number): KeyName[] => KEYS_TO[((degrees % 360) + 360) % 360]!;

  /** Steps a game with player 0 on a keyboard half, those keys held all the while. */
  const withKeys = ({ game }: Pick<ReturnType<typeof standOn>, "game">, half: Half) => {
    const { steer } = createStickSteering();
    return (steps: number, ...held: KeyName[]): PlayerInput => {
      const codes = held.map((key) => ({ jump: "Space", ...HALVES[half] })[key]);
      const raw = { heldKeys: new Set<string>(codes), gamepads: [] };
      const inputs = mapPlayerInputs(raw, [{ kind: "keyboard", layout: half }]);
      let last: PlayerInput = nobody;
      for (let i = 0; i < steps; i += 1) {
        const steered = steer("stick", inputs, { bodies: playersInPlay(game), isRound: true });
        last = steered[0]!;
        stepGame(game, steered, dt);
      }
      return last;
    };
  };
  const degreesOf = (at: ReturnType<typeof standOn>): number => (at.angleNow() * 180) / Math.PI;
  const pressesOf = ({ blob }: ReturnType<typeof standOn>): number =>
    blob.jumpCount + blob.airJumpPressCount + blob.wallJumpCount;

  it("should run to where the keys point and stand there, on every side and the diagonals", () => {
    for (const half of BOTH) {
      for (const to of SIDES) {
        for (const away of [90, -90]) {
          const at = standOn(0, to + away);
          const press = withKeys(at, half);
          press(20);
          press(120 * 2, ...keysTo(to));
          expect(degreesOff(degreesOf(at), to)).toBeLessThan(9);
          // A second key along the ground: on to half way between the two.
          press(120, ...keysTo(to), ...keysTo(to + away));
          expect(degreesOff(degreesOf(at), to + away / 2)).toBeLessThan(9);
          const settled = at.angleNow();
          press(60, ...keysTo(to), ...keysTo(to + away));
          expect(at.angleNow()).toBeCloseTo(settled, 6);
          expect(at.blob.grounded).toBe(true);
          expect(pressesOf(at)).toBe(0);
          expect(at.blob.crouchCount).toBe(0);
        }
      }
    }
  });

  it("should never jump while running all the way round with changing keys", () => {
    for (const half of BOTH) {
      for (const way of [1, -1]) {
        const at = standOn(0, -90);
        const press = withKeys(at, half);
        press(20);
        // Each next key goes down before the last one is let go.
        for (let turn = 1; turn <= 8; turn += 1) {
          const [last, next] = [keysTo(-90 + way * 90 * (turn - 1)), keysTo(-90 + way * 90 * turn)];
          press(4, ...(turn === 1 ? [] : last), ...next);
          press(150, ...next);
          expect(degreesOff(degreesOf(at), -90 + way * 90 * turn)).toBeLessThan(9);
        }
        expect(pressesOf(at)).toBe(0);
        expect(at.blob.crouchCount).toBe(0);
      }
    }
  });

  it("should jump from every side with the key away from the planet, and Space on the left half", () => {
    for (const half of BOTH) {
      for (const deg of EIGHT) {
        for (const key of half === "left" ? [...keysTo(deg), "jump" as const] : keysTo(deg)) {
          const at = standOn(0, deg);
          const press = withKeys(at, half);
          press(20);
          press(3, key);
          expect(at.blob.jumpCount).toBe(1);
          const up = toBody(at.blob.down, { x: at.blob.vx, y: at.blob.vy });
          expect(up.y).toBeLessThan(-400);
        }
      }
    }
  });

  it("should crouch on every side with the keys toward the planet, and roll to the side", () => {
    for (const half of BOTH) {
      for (const deg of EIGHT) {
        const at = standOn(0, deg);
        const press = withKeys(at, half);
        press(20);
        press(60, ...keysTo(deg + 180));
        expect(at.blob.crouching).toBe(true);
        expect(degreesOff(degreesOf(at), deg)).toBeLessThan(1);
      }
      for (const deg of SIDES) {
        const at = standOn(0, deg);
        const press = withKeys(at, half);
        press(20);
        press(120, ...keysTo(deg + 180), ...keysTo(deg + 90));
        expect(at.blob.rollSource).toBe("crouch");
      }
    }
  });

  it("should jump higher the longer the key is held, also when the blob turns on the way", () => {
    for (const half of BOTH) {
      for (const deg of SIDES) {
        const peak = (holdSteps: number): number => {
          const at = standOn(0, deg);
          const press = withKeys(at, half);
          const along = keysTo(deg + 90);
          press(20);
          press(30, ...along);
          press(holdSteps, ...along, ...keysTo(deg));
          let highest = 0;
          for (let i = 0; i < 60; i += 1) {
            press(1, ...along);
            const { x, y } = bodyCenter(at.blob);
            highest = Math.max(highest, Math.hypot(x - at.planet.x, y - at.planet.y));
          }
          expect(at.blob.jumpCount).toBe(1);
          return highest;
        };
        expect(peak(36)).toBeGreaterThan(peak(5) + 20);
      }
    }
  });

  it("should headbutt on a second press of the key away from the planet, from each side", () => {
    for (const half of BOTH) {
      for (const deg of SIDES) {
        const at = standOn(0, deg);
        const press = withKeys(at, half);
        press(20);
        press(12, ...keysTo(deg));
        press(20);
        expect(at.game.dive.motions[at.blob.id]!.phase).toBe("idle");
        press(3, ...keysTo(deg));
        const motion = at.game.dive.motions[at.blob.id]!;
        expect(motion).toMatchObject({ phase: "windup", trigger: "jump" });
        expect(motion.dirX).toBeCloseTo(Math.cos((deg * Math.PI) / 180), 1);
        expect(motion.dirY).toBeCloseTo(Math.sin((deg * Math.PI) / 180), 1);
      }
    }
  });

  it("should run on after a landing with the keys held, without a crouch or a jump", () => {
    for (const half of BOTH) {
      for (const deg of SIDES) {
        for (const turn of [90, -90]) {
          const at = standOn(0, deg);
          const press = withKeys(at, half);
          const along = keysTo(deg + turn);
          press(20);
          press(20, ...along);
          press(12, ...along, ...keysTo(deg));
          for (let i = 0; i < 120 * 6 && !at.blob.grounded; i += 1) press(1, ...along);
          expect(at.blob.grounded).toBe(true);
          press(60, ...along);
          expect(pressesOf(at)).toBe(1);
          expect(at.blob.crouchCount).toBe(0);
        }
      }
    }
  });

  it("should play on top of a planet as on a flat level: run, jump, hop, second press", () => {
    const counts = (codes: KeyName[][], flat: boolean) => {
      // Alone: a neighbour's pull would lean a high blob.
      const at = standOn(0, -90, { level: { ...planets, gravitySources: [sources[0]!] } });
      const game = flat ? newGame() : at.game;
      if (flat) stepFor(game, 1, [nobody]);
      const blob = game.players[0]!;
      const press = withKeys({ game }, "left");
      const isFlatPress = (held: KeyName[]): void => {
        const inputs = keys(...held.map((key) => HALVES.left[key])).slice(0, 1);
        for (let i = 0; i < 10; i += 1) stepGame(game, inputs, dt);
      };
      press(20);
      codes.forEach((held) => (flat ? isFlatPress(held) : press(10, ...held)));
      const { jumpCount, airJumpPressCount, crouchCount, grounded } = blob;
      const along = toBody(blob.down, { x: blob.vx, y: blob.vy }).x;
      const moving = Math.abs(along) < 10 ? 0 : Math.sign(along);
      return { jumpCount, airJumpPressCount, crouchCount, grounded, moving };
    };
    const plays: KeyName[][][] = [
      [["right"], ["right"]],
      [["right"], ["right", "up"], ["right", "up"]],
      [["up"], [], ["up"]],
      [["jump"], ["jump", "up"]],
      [["up"], ["up", "left"], ["left"]],
      [["down"], ["down"]],
      [["down"], ["down", "jump"]],
      [["down", "right"]],
      [["right"], ["right", "down"]],
    ];
    for (const play of plays) expect(counts(play, false)).toEqual(counts(play, true));
  });

  it("should come down sooner when pushed toward the planet and never later when pushed away", () => {
    const airSteps = (moveY: number): number => {
      const { blob, step } = standOn(0, 0);
      step(30);
      step(2, { jump: true });
      let steps = 0;
      while (!blob.grounded && steps < 1000) {
        step(1, { jump: true, moveY });
        steps += 1;
      }
      return steps;
    };
    expect(airSteps(1)).toBeLessThan(airSteps(0));
    expect(airSteps(-1)).toBe(airSteps(0));
  });

  it("should kick off a wall that stands on any side of a planet", () => {
    for (const deg of SIDES) {
      const planet = sources[0]!;
      const angle = (deg * Math.PI) / 180;
      // A post standing straight up on the planet, clockwise of the blob.
      const at = (height: number, turn: number) => ({
        x: planet.x + Math.cos(angle + turn) * height,
        y: planet.y + Math.sin(angle + turn) * height,
      });
      const points = [at(180, 0.15), at(500, 0.15), at(500, 0.25), at(180, 0.25)];
      const post = { shape: { type: "polygon" as const, points }, materialId: "stone" };
      // Alone: a neighbour's pull tilts the blob up there, and a leaning wall is slid up, not kicked.
      const level = { ...planets, gravitySources: [planet], terrain: [...planets.terrain, post] };
      const { blob, step } = standOn(0, deg, { level });
      step(60);
      step(20, { moveX: 1, jump: true });
      for (let i = 0; i < 80 && blob.wallDir === 0; i += 1) step(1, { moveX: 1 });
      expect(blob.wallDir).toBe(1);
      step(2, { moveX: 1, jump: true });
      expect(blob.wallJumpCount).toBe(1);
      const kick = toBody(blob.down, { x: blob.vx, y: blob.vy });
      expect(kick.x).toBeLessThan(-300);
      expect(kick.y).toBeLessThan(-500);
    }
  });

  it("should crouch in place and roll along the ground on any side of a planet", () => {
    for (const deg of SIDES) {
      const { blob, step, angleNow } = standOn(0, deg);
      step(60);
      const before = angleNow();
      step(30, { crouch: true });
      expect(blob.crouching).toBe(true);
      expect(angleNow()).toBeCloseTo(before, 6);
      // Winds up for `crouchRollDelay`.
      step(110, { crouch: true, moveX: 1 });
      expect(blob.rollSource).not.toBeNull();
      let onGround = 0;
      for (let i = 0; i < 60; i += 1) {
        step(1, { crouch: true, moveX: 1 });
        if (blob.grounded) onGround += 1;
      }
      expect(onGround).toBe(60);
      const next = angleNow();
      expect(Math.atan2(Math.sin(next - before), Math.cos(next - before))).toBeGreaterThan(0.3);
    }
  });

  it("should run all the way round every planet both ways without leaving the ground", () => {
    for (const index of PLANETS) {
      for (const moveX of [1, -1]) {
        const { blob, planet, step, angleNow } = standOn(index, -90);
        step(30);
        const laps = (2 * Math.PI * (planet.radius + 14)) / DEFAULT_GAME_TUNABLES.player.runSpeed;
        let turned = 0;
        let angle = angleNow();
        for (let i = 0; i < (laps + 0.5) * 120; i += 1) {
          step(1, { moveX });
          expect(blob.grounded).toBe(true);
          const next = angleNow();
          turned += Math.atan2(Math.sin(next - angle), Math.cos(next - angle));
          angle = next;
        }
        expect(turned * moveX).toBeGreaterThan(Math.PI * 2);
      }
    }
  });

  it("should walk out of a crater on every side of every planet, without a jump", () => {
    for (const index of PLANETS) {
      for (const deg of SIDES) {
        for (const moveX of [1, -1]) {
          const { game, blob, edge, step } = standOn(index, deg);
          clearCrater(game.arena.terrain, { ...edge, reach: 46, shape: "round" });
          step(60);
          const inside = Math.hypot(bodyCenter(blob).x - edge.x, bodyCenter(blob).y - edge.y);
          expect(inside).toBeLessThan(46);
          step(120, { moveX });
          const out = Math.hypot(bodyCenter(blob).x - edge.x, bodyCenter(blob).y - edge.y);
          expect(out).toBeGreaterThan(60);
        }
      }
    }
  });

  it("should land every jump, also when running on in the air", () => {
    const landedOn = new Set<number>();
    for (const index of PLANETS) {
      for (const deg of [-90, -30, 30, 90, 150, 210]) {
        for (const moveX of [0, 1]) {
          const { blob, step } = standOn(index, deg);
          step(30, { moveX });
          step(12, { moveX, jump: true });
          let steps = 0;
          while (!blob.grounded && steps < 120 * 12) {
            step(1, { moveX, jump: true });
            steps += 1;
          }
          expect(blob.grounded).toBe(true);
          const center = bodyCenter(blob);
          const gaps = sources.map((s) => Math.hypot(center.x - s.x, center.y - s.y) - s.radius);
          landedOn.add(gaps.indexOf(Math.min(...gaps)));
        }
      }
    }
    expect(landedOn.size).toBe(3);
  });

  it("should drift to a planet when a blob is still where the pulls cancel", () => {
    const { game, blob, step } = standOn(0, -90);
    // The weakest pull of the level, between the three planets.
    placePlayer(blob, { x: 800, y: 474 });
    expect(downAt(game.tunables.world, { x: 800, y: 460 }).strength).toBeLessThan(100);
    step(120 * 3);
    expect(blob.grounded).toBe(true);
  });

  /** The planet a point is nearest to, and how far above its surface it is. */
  const nearestTo = (at: { x: number; y: number }) => {
    const gaps = sources.map((s) => Math.hypot(at.x - s.x, at.y - s.y) - s.radius);
    const gap = Math.min(...gaps);
    return { index: gaps.indexOf(gap), gap };
  };
  /** A fresh game whose players stay out of the way of what falls. */
  const emptySky = () => {
    const game = createGameState({ level: planets, tunables: DEFAULT_GAME_TUNABLES });
    stepGame(game, [nobody], dt);
    game.players.length = 0;
    return game;
  };

  it("should land every crate standing on a planet, wherever it is dropped", () => {
    const landedOn = new Set<number>();
    for (let x = 40; x < 1600; x += 120) {
      for (let y = 40; y < 1000; y += 120) {
        if (nearestTo({ x, y }).gap < 40) continue;
        const { arena, killZone, tunables } = emptySky();
        const { crates } = createCollectiblesState(tunables);
        crates.dropTimer = 0;
        const step = { crates, drops: [{ at: { x, y } }], players: [], terrain: arena.terrain };
        for (let i = 0; i < 240; i += 1) {
          stepWeaponCrates({ ...step, bounds: killZone, tunables, dt, bursts: [] });
        }
        const crate = crates.list[0]!;
        expect(crate.grounded).toBe(true);
        const { index, gap } = nearestTo(crate);
        landedOn.add(index);
        expect(Math.abs(gap)).toBeLessThan(3);
        const { x: cx, y: cy, radius } = sources[index]!;
        const inward = ((cx - crate.x) * crate.down.x + (cy - crate.y) * crate.down.y) / radius;
        expect(inward).toBeGreaterThan(0.99);
      }
    }
    expect(landedOn.size).toBe(3);
  });

  it("should let a crate fall on when its ground is blasted away, and hand it to who touches it", () => {
    const { game, blob, step } = standOn(0, 90);
    const { crates } = game.collectibles;
    const at = { x: 460, y: 570 + 260 };
    crates.dropTimer = 1e6;
    const down = downAt(game.tunables.world, at);
    const falling = { id: 50, itemId: "torch" as const, ...at, down, vy: 0, grounded: false };
    crates.list = [{ ...falling, ageSeconds: 0, groundedSeconds: 0 }];
    placePlayer(blob, { x: 460, y: 369 }, { x: 0, y: 1, strength: 1400 });
    step(60);
    const crate = crates.list[0]!;
    expect(crate.grounded).toBe(true);
    const height = crate.y;
    clearCrater(game.arena.terrain, { x: 460, y: 770, reach: 46, shape: "round" });
    step(60);
    expect(crate.grounded).toBe(true);
    expect(crate.y).toBeLessThan(height - 20);
    placePlayer(blob, { x: crate.x, y: crate.y }, crate.down);
    step(2);
    expect(crates.list).toEqual([]);
    expect(game.combat.fighters.get(blob.id)?.weapon?.itemId).toBe("torch");
  });

  it("should drop every point orb from outside the planet straight onto its point", () => {
    const game = emptySky();
    const points = planets.collectibles.map(({ at }) => at);
    const reached = new Set<string>();
    for (let i = 0; i < 120 * 60; i += 1) {
      stepGame(game, [], dt);
      // Each orb that reached its point makes room for the next.
      game.collectibles.orbs = game.collectibles.orbs.filter((orb) => {
        if (orb.restSeconds > 0) reached.add(`${orb.x},${orb.y}`);
        return orb.restSeconds === 0;
      });
    }
    expect([...reached].sort()).toEqual(points.map(({ x, y }) => `${x},${y}`).sort());
  });

  const stepObjects = (game: ReturnType<typeof emptySky>): void => {
    const { arena, tunables, killZone, fire, ice, blobFire } = game;
    stepPhysicsObjects(game.physicsObjects, {
      ...{ terrain: arena.terrain, tunables, killZone, fire, ice, blobFire, dt },
      ...{ players: [], blasts: [], isDiving: () => false, now: game.timeSeconds },
    });
  };

  it("should bring a hard-hit ball to rest on a planet instead of circling it", () => {
    const game = emptySky();
    const proto = game.physicsObjects.objects[0]!;
    for (let k = 0; k < 24; k += 1) {
      const planet = sources[k % 3]!;
      const [out, way] = [k * 2.399, k * 1.13];
      const height = planet.radius + 40 + (k % 5) * 30;
      const ball = {
        ...proto,
        x: planet.x + Math.cos(out) * height,
        y: planet.y + Math.sin(out) * height,
        vx: Math.cos(way) * 1300,
        vy: Math.sin(way) * 1300,
      };
      game.physicsObjects.objects = [ball];
      let onGround = 0;
      for (let i = 0; i < 120 * 20 && onGround < 60; i += 1) {
        stepObjects(game);
        onGround = ball.grounded ? onGround + 1 : 0;
      }
      expect(onGround).toBe(60);
      expect(game.physicsObjects.moments.some(({ kind }) => kind === "pop")).toBe(false);
    }
  });

  it("should bend a rocket toward a planet at its own speed, and end every rocket", () => {
    const { game, blob, step } = standOn(0, -90);
    const armed = () => {
      game.combat.fighters.get(blob.id)!.weapon = { itemId: "rocket-launcher", ammo: 6 };
    };
    armed();
    step(1, { aimX: 1, fire: true });
    const [rocket] = game.combat.rockets;
    const from = { x: rocket!.x, y: rocket!.y };
    step(12);
    // Shot level over the top: it dips toward the planet, a little.
    expect(rocket!.dirY).toBeGreaterThan(0.05);
    expect(rocket!.dirY).toBeLessThan(0.3);
    const flown = Math.hypot(rocket!.x - from.x, rocket!.y - from.y);
    expect(flown).toBeGreaterThan(DEFAULT_GAME_TUNABLES.combat.rocket.speed * 12 * dt * 0.99);
    for (let i = 0; i < 24; i += 1) {
      armed();
      step(1, { aimX: Math.cos(i), aimY: Math.sin(i), fire: true });
      step(60);
    }
    step(120 * (DEFAULT_GAME_TUNABLES.combat.rocket.maxLifetime + 0.1));
    expect(game.combat.rockets).toEqual([]);
  });

  it("should set every falling bomb off on a planet when a planet level is a survival round", () => {
    const { arena, killZone, tunables } = emptySky();
    const bombs = createBombsState(5);
    let gone = 0;
    for (let i = 0; i < 120 * 30; i += 1) {
      const step = { bombs, bounds: planets.bounds, killZone, terrain: arena.terrain, players: [] };
      const went = stepBombs({ ...step, tunables, timeSeconds: i * dt, dt });
      for (const { at } of went) expect(nearestTo(at).gap).toBeLessThan(25);
      gone += went.length;
    }
    expect(gone).toBeGreaterThan(5);
    expect(bombs.nextId - 1 - gone).toBe(bombs.list.length);
  });

  /** A game with one blob let go at rest, `out` from the drain's middle at `deg`. */
  const nearDrain = (out: number, deg: number) => {
    const made = standOn(0, -90, { level: withDrain });
    const angle = (deg * Math.PI) / 180;
    const away = { x: Math.cos(angle), y: Math.sin(angle) };
    const at = { x: drain.x + away.x * out, y: drain.y + away.y * out };
    placePlayer(made.blob, at, downAt(made.game.tunables.world, at));
    return { ...made, away };
  };

  it("should take a blob down the drain like one that fell out, and bring it back on a planet", () => {
    const { game, blob, step } = nearDrain(100, 200);
    step(90);
    const outs = game.combat.events.filter((event) => event.type === "playerEliminated");
    expect(outs).toMatchObject([{ victimSlot: 0, cause: "out-of-bounds" }]);
    expect(game.rules.scores[0]).toBeLessThan(0);
    step(120 * 4);
    expect(playersInPlay(game)).toEqual([blob]);
    expect(blob.grounded).toBe(true);
  });

  it("should let a blob headbutt clear of the drain from 100 units out", () => {
    let clear = 0;
    for (let deg = 0; deg < 360; deg += 45) {
      const { game, blob, away, step } = nearDrain(100, deg);
      step(20);
      step(20, { aimX: away.x, aimY: away.y, fire: true });
      for (let i = 0; i < 600 && !blob.grounded; i += 1) step(1);
      const isOut = game.combat.fighters.get(blob.id)?.eliminated;
      if (blob.grounded && !isOut) clear += 1;
    }
    expect(clear).toBeGreaterThanOrEqual(6);
  });

  it("should swallow crates, balls and rockets without a blast", () => {
    const { game, step } = nearDrain(400, 200);
    const { world } = game.tunables;
    const at = { x: drain.x, y: drain.y - 60 };
    const { crates } = game.collectibles;
    crates.dropTimer = 1e6;
    const falling = { id: 50, itemId: "torch" as const, ...at, down: downAt(world, at), vy: 0 };
    crates.list = [{ ...falling, grounded: false, ageSeconds: 0, groundedSeconds: 0 }];
    const ball = game.physicsObjects.objects[0]!;
    Object.assign(ball, {
      x: drain.x + 90,
      y: drain.y,
      vx: 0,
      vy: 0,
      sleepShape: null,
      restSeconds: 0,
    });
    const [dirX, dirY] = [1, 0];
    const rocket = { id: 51, kind: "rocket" as const, targetId: null, ownerSlot: 0, ownerId: "p0" };
    game.combat.rockets = [{ ...rocket, x: drain.x - 200, y: drain.y, dirX, dirY, age: 0.1 }];
    step(60);
    expect(crates.list).toEqual([]);
    expect(ball.goneUntil).not.toBeNull();
    expect(game.combat.rockets).toEqual([]);
    expect(game.combat.events.some((event) => event.type === "explosion")).toBe(false);
  });

  it("should swallow a bomb without setting it off", () => {
    const { arena, killZone, tunables } = standOn(0, -90, { level: withDrain }).game;
    const bombs = createBombsState(5);
    bombs.list = [{ id: 1, x: drain.x, y: drain.y - 90, vy: 0, spawnedAt: 0 }];
    const step = { bombs, bounds: planets.bounds, killZone, terrain: arena.terrain, players: [] };
    let gone = 0;
    // Before the first wave: only this bomb is there.
    for (let i = 0; i < 90; i += 1) {
      gone += stepBombs({ ...step, tunables, timeSeconds: 0, dt }).length;
    }
    expect(bombs.list).toEqual([]);
    expect(gone).toBe(0);
  });

  it("should bring a blob that is blasted far into space back within seconds", () => {
    for (let deg = 0; deg < 360; deg += 30) {
      const { game, blob, step } = standOn(0, deg);
      const angle = (deg * Math.PI) / 180;
      step(30);
      Object.assign(blob, { vx: Math.cos(angle) * 1600, vy: Math.sin(angle) * 1600 });
      blob.grounded = false;
      const { bounds } = planets;
      let [away, longest] = [0, 0];
      const isOver = () => blob.grounded || game.combat.fighters.get(blob.id)?.eliminated === true;
      for (let i = 0; i < 120 * 10 && (i < 10 || !isOver()); i += 1) {
        step(1);
        const { x, y } = bodyCenter(blob);
        const inside = x > bounds.x && x < bounds.x + bounds.w && y > bounds.y && y < bounds.h;
        away = inside ? 0 : away + 1;
        longest = Math.max(longest, away);
      }
      expect(isOver()).toBe(true);
      expect(longest / 120).toBeLessThan(3.5);
    }
  });

  it("should hit a rival beside you on the round ground when headbutting on any side of a planet", () => {
    const planet = planets.gravitySources![0]!;
    for (const deg of [-90, 0, 90, 180]) {
      const game = createGameState({ level: planets, tunables: DEFAULT_GAME_TUNABLES });
      stepGame(game, [nobody, nobody], dt);
      const [attacker, victim] = game.players as [PlayerState, PlayerState];
      const standAt = (player: PlayerState, angle: number): void => {
        const out = planet.radius + 1;
        const at = {
          x: planet.x + Math.cos(angle) * out,
          y: planet.y + Math.sin(angle) * out,
        };
        placePlayer(player, at, downAt(game.tunables.world, at));
      };
      const angle = (deg * Math.PI) / 180;
      standAt(attacker, angle);
      standAt(victim, angle + 0.42);
      // Until the spawn protection is over.
      for (let i = 0; i < 400; i += 1) stepGame(game, [nobody, nobody], dt);
      const health = () => game.combat.fighters.get(victim.id)!.health;
      const before = health();
      const aim = { aimX: victim.x - attacker.x, aimY: victim.y - attacker.y };
      for (let i = 0; i < 60; i += 1)
        stepGame(game, [{ ...nobody, ...aim, fire: i < 4 }, nobody], dt);
      expect(health()).toBe(before - 1);
    }
  });
});

describe("gameSim with a stream", () => {
  /** A loop round open air above a floor; the blobs and the loose things meet it there. */
  const RIVER = `<svg data-level-format="2" viewBox="0 0 1600 900" data-level-id="river" data-title="River">
    <rect data-role="bounds" x="0" y="0" width="1600" height="900" fill="none"/>
    <rect data-role="terrain" data-material="stone" x="0" y="800" width="1600" height="60"/>
    <path data-role="stream" d="M400 300 H1200 A100 100 0 0 1 1200 500 H400 A100 100 0 0 1 400 300 Z" stroke-width="90"/>
    <rect data-role="object" data-kind="ball" x="770" y="280" width="40" height="40"/>
    <circle data-role="spawn" cx="100" cy="760" r="10"/><circle data-role="spawn" cx="1500" cy="760" r="10"/>
    <circle data-role="drop" cx="800" cy="200" r="10"/></svg>`;
  const parsed = parseLevelFile(RIVER);
  if (!parsed.ok) throw new Error("river level");
  const river = parsed.level;
  const { stream: flow } = DEFAULT_GAME_TUNABLES.world;
  const idle = { ...EMPTY_PLAYER_INPUT, connected: true };

  /** A game with blob 0 let go in the upper reach, which flows to the right at y 300. */
  const riding = () => {
    const game = createGameState({ level: river, tunables: DEFAULT_GAME_TUNABLES });
    stepGame(game, [idle], dt);
    const blob = game.players[0]!;
    placePlayer(blob, { x: 500, y: 314 });
    const step = (seconds: number, input: Partial<PlayerInput> = {}): void => {
      for (let t = 0; t < seconds; t += dt) stepGame(game, [{ ...idle, ...input }], dt);
    };
    return { game, blob, step };
  };

  it("should import the stream without a warning", () => {
    expect(parsed.warnings.filter(({ code }) => code === "W31")).toEqual([]);
    expect(river.streams).toHaveLength(1);
  });

  it("should carry a blob all the way round when it does nothing", () => {
    const { blob, step } = riding();
    step(1);
    expect(blob.vx).toBeCloseTo(flow.speed, -1);
    expect(bodyCenter(blob).y).toBeCloseTo(300, -1);
    step(2);
    expect(blob.vx).toBeLessThan(-flow.speed * 0.8);
    expect(Math.abs(bodyCenter(blob).y - 500)).toBeLessThan(20);
    step(4);
    expect(blob.stream).toMatchObject({ grip: 1, catchCount: 1 });
  });

  it("should let a blob out upward when it jumps, and take it back when it falls in again", () => {
    const { blob, step } = riding();
    step(0.5);
    step(0.3, { jump: true });
    expect(blob.stream!.grip).toBe(0);
    expect(bodyCenter(blob).y).toBeLessThan(250);
    step(1.2);
    expect(blob.stream).toMatchObject({ grip: 1, catchCount: 2 });
  });

  it("should drop a blob through to the ground when it crouches", () => {
    const { blob, step } = riding();
    step(0.5);
    step(1.5, { crouch: true });
    expect(blob.grounded).toBe(true);
    expect(blob.y).toBeCloseTo(800, 0);
  });

  it("should leave the headbutt ready when it was spent before getting in", () => {
    const { game, blob, step } = riding();
    game.dive.motions[blob.id]!.charged = false;
    step(0.1);
    expect(game.dive.motions[blob.id]!.charged).toBe(true);
  });

  it("should fly a rocket straight through the stream, and knock out the blob it hits", () => {
    const { game, blob, step } = riding();
    step(0.5);
    const { x } = bodyCenter(blob);
    const shoot = (from: number) =>
      game.combat.rockets.push({
        id: game.combat.nextEntityId++,
        kind: "rocket",
        targetId: null,
        ownerSlot: 1,
        ownerId: "p1",
        x: from,
        y: 200,
        dirX: 0,
        dirY: 1,
        age: 0,
      });
    shoot(1000);
    step(0.15);
    expect(game.combat.rockets[0]!.x).toBe(1000);
    expect(game.combat.rockets[0]!.y).toBeGreaterThan(260);
    game.combat.fighters.get(blob.id)!.invulnerableUntil = 0;
    placePlayer(blob, { x, y: 314 });
    // Ahead of the rider by what the flow covers while the rocket comes down.
    shoot(x + 40);
    step(0.3);
    expect(blob.rollSource).toBe("hit");
    expect(blob.stream!.grip).toBe(0);
  });

  it("should let go of a blob when something solid holds it still in the flow", () => {
    const wall = {
      shape: { type: "rect" as const, x: 700, y: 200, w: 40, h: 200 },
      materialId: "stone",
    };
    const level = { ...river, objects: [], terrain: [...river.terrain, wall] };
    const game = createGameState({ level, tunables: DEFAULT_GAME_TUNABLES });
    stepGame(game, [idle], dt);
    const blob = game.players[0]!;
    placePlayer(blob, { x: 600, y: 314 });
    let lowest = 0;
    for (let t = 0; t < 1.5; t += dt) {
      stepGame(game, [idle], dt);
      lowest = Math.max(lowest, blob.y);
    }
    expect(lowest).toBeGreaterThan(420);
  });

  it("should swim to the side a stick is pushed, and only a new push toward the ground drops it", () => {
    const { game, blob, step } = riding();
    step(0.5);
    const lift = (moveY: number): number => {
      step(0.6, { moveY });
      return bodyCenter(blob).y;
    };
    expect(lift(-1)).toBeLessThan(lift(0) - 10);
    const { steer } = createStickSteering();
    const push = (stick: { x: number; y: number }) => {
      const moment = { bodies: playersInPlay(game), isRound: true };
      stepGame(game, steer("stick", [{ ...idle, stick }], moment), dt);
    };
    for (let i = 0; i < 30; i += 1) push({ x: 1, y: 0 });
    expect(blob.stream!.grip).toBeGreaterThan(0);
    for (let i = 0; i < 30; i += 1) push({ x: 0, y: 1 });
    expect(blob.stream!.grip).toBe(0);
  });

  it("should not carry a blob whose feet are on the ground", () => {
    const low = {
      ...river.streams![0]!,
      points: [
        { x: 0, y: 790 },
        { x: 1600, y: 790 },
      ],
      closed: false,
    };
    const game = createGameState({
      level: { ...river, streams: [low] },
      tunables: DEFAULT_GAME_TUNABLES,
    });
    stepGame(game, [idle], dt);
    const blob = game.players[0]!;
    placePlayer(blob, { x: 600, y: 800 });
    blob.grounded = true;
    for (let t = 0; t < 1; t += dt) stepGame(game, [idle], dt);
    expect(blob.x).toBeCloseTo(600, 0);
  });

  it("should float a frozen blob along like a rider", () => {
    const { game, blob, step } = riding();
    chillBlob(game.ice, blob, {
      bySlot: 1,
      now: game.timeSeconds,
      dt: game.tunables.ice.blob.freezeSeconds,
      terrain: game.arena.terrain,
      tunables: game.tunables,
    });
    step(0.4);
    expect(isFrozen(game.ice, blob)).toBe(true);
    expect(blob.vx).toBeGreaterThan(flow.speed * 0.8);
  });

  it("should float balls and crates slower than riders, and let a crate sink in the end", () => {
    const { game, step } = riding();
    const slow = flow.speed * flow.looseShare;
    step(1);
    expect(game.physicsObjects.objects[0]!.vx).toBeCloseTo(slow, -1);
    // The first crate falls from (800, 200) into the upper reach.
    step(DEFAULT_GAME_TUNABLES.combat.drops.firstDelaySeconds + 0.5);
    const crate = game.collectibles.crates.list[0]!;
    const { x } = crate;
    step(0.5);
    expect(crate.x - x).toBeCloseTo(slow * 0.5, -1);
    expect(crate.grounded).toBe(false);
    step(flow.crateSeconds + 2);
    expect(crate.grounded).toBe(true);
    expect(crate.y).toBeCloseTo(800, 0);
  });

  it("should swim on Milky Way with the keys, and leave by a fresh press away or toward", () => {
    const file = parseLevelFile(readFileSync("public/levels/milky-way.html", "utf8"));
    if (!file.ok) throw new Error("milky-way does not import");
    const ride = (...then: string[]) => {
      const game = createGameState({ level: file.level, tunables: DEFAULT_GAME_TUNABLES });
      stepGame(game, [idle], dt);
      const blob = game.players[0]!;
      const at = file.level.streams![0]!.points[0]!;
      placePlayer(blob, at, downAt(game.tunables.world, at));
      const { steer } = createStickSteering();
      const press = (steps: number, ...codes: string[]): void => {
        const raw = { heldKeys: new Set(codes), gamepads: [] };
        const inputs = mapPlayerInputs(raw, [{ kind: "keyboard", layout: "right" }]);
        for (let i = 0; i < steps; i += 1) {
          const moment = { bodies: playersInPlay(game), isRound: true };
          stepGame(game, steer("stick", inputs, moment), dt);
        }
      };
      press(20);
      expect(blob.stream!.grip).toBeGreaterThan(0);
      const { down } = blob;
      const nearest = (way: { x: number; y: number }): string =>
        Math.abs(way.x) > Math.abs(way.y)
          ? way.x > 0
            ? "ArrowRight"
            : "ArrowLeft"
          : way.y > 0
            ? "ArrowDown"
            : "ArrowUp";
      const codes = {
        away: nearest({ x: -down.x, y: -down.y }),
        toward: nearest(down),
        side: nearest({ x: down.y, y: -down.x }),
      };
      then.forEach((key) => press(6, codes[key as keyof typeof codes]));
      return blob;
    };
    const swims = ride("side");
    expect(swims.stream!.grip).toBeGreaterThan(0);
    expect(swims.jumpCount).toBe(0);
    expect(ride("away")).toMatchObject({ jumpCount: 1, stream: { grip: 0 } });
    expect(ride("toward")).toMatchObject({ jumpCount: 0, stream: { grip: 0 } });
  });
});
