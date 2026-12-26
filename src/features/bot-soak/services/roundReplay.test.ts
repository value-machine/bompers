import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import type { PlayerInput } from "@/shared/types/gameInput.types";
import { EMPTY_PLAYER_INPUT } from "@/shared/utils/gameInputMapping";
import { hashSeed, seededRandom } from "@/shared/utils/seededRandom";
import { parseLevelFile } from "@/features/level-file/api/levelFileApi";
import { createGameState, stepGame, type GameState } from "@/features/match/api/matchApi";

/**
 * Replays short scripted rounds on real levels and compares a fingerprint of where everything
 * ended up on the way: any change to how existing levels play shows here, however small.
 * Red after a change that should not alter play: the change is wrong. Red after a deliberate one
 * (a tunable, a move, a level): check that it was deliberate, then `pnpm test:run <this file> -u`.
 */
const SECONDS = 12;
const PLAYERS = 4;
const STEPS_PER_MARK = 20;

/** A player that holds each button and direction for a random while, the same way every time. */
function scriptedPlayer(seed: number): () => PlayerInput {
  const random = seededRandom(seed);
  const input: PlayerInput = { ...EMPTY_PLAYER_INPUT, connected: true };
  return () => {
    // Each kind of input changes about three times a second.
    if (random() < 0.025) input.moveX = Math.round(random() * 2 - 1);
    if (random() < 0.025) {
      const angle = Math.round(random() * 16) * (Math.PI / 8);
      input.aimX = Math.cos(angle);
      input.aimY = Math.sin(angle);
    }
    if (random() < 0.04) input.jump = random() < 0.5;
    if (random() < 0.03) input.fire = random() < 0.4;
    if (random() < 0.02) input.crouch = random() < 0.25;
    return { ...input };
  };
}

/** What play is about: where bodies are, how they move, health, ground and points. */
const factsOf = ({ players, combat, physicsObjects, arena, rules }: GameState): unknown => [
  players.map((p) => [p.x, p.y, p.vx, p.vy, p.grounded, p.landCount, p.groundBelowY]),
  players.map((p) => combat.fighters.get(p.id)?.health),
  combat.rockets.map((r) => [r.x, r.y]),
  physicsObjects.objects.map((o) => [o.x, o.y, o.vx, o.vy]),
  [arena.terrain.shapeVersion, arena.terrain.frozenVersion, rules.scores],
];

function replay(file: string): string {
  const parsed = parseLevelFile(readFileSync(`public/levels/${file}.html`, "utf8"));
  if (!parsed.ok) throw new Error(`${file} does not import`);
  const state = createGameState({ level: parsed.level, tunables: DEFAULT_GAME_TUNABLES });
  const script = Array.from({ length: PLAYERS }, (_, i) =>
    scriptedPlayer(hashSeed(`${file} ${i}`))
  );
  const dt = 1 / state.tunables.sim.stepHz;
  let print = 0;
  for (let step = 1; step <= SECONDS * state.tunables.sim.stepHz; step += 1) {
    stepGame(
      state,
      script.map((next) => next()),
      dt
    );
    if (step % STEPS_PER_MARK === 0) print = hashSeed(`${print}${JSON.stringify(factsOf(state))}`);
  }
  return print.toString(16);
}

describe("round replay", () => {
  // Slopes and ice; moving parts and crushers; balls and karts; headbutt resets over gaps.
  it("should play existing levels exactly as before when nothing about play changed", () => {
    const levels = ["slush-bowl", "piston-works", "ball-playground", "floating-garden"];
    const prints = Object.fromEntries(levels.map((level) => [level, replay(level)]));
    expect(prints).toMatchInlineSnapshot(`
      {
        "ball-playground": "c2336b68",
        "floating-garden": "a5418bb4",
        "piston-works": "981a5f",
        "slush-bowl": "83250487",
      }
    `);
  });
});
