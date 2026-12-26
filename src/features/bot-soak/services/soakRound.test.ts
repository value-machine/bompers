import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { LevelDefinition } from "@/features/level/api/levelApi";
import { parseLevelFile } from "@/features/level-file/api/levelFileApi";
import { playSoakRound } from "@/features/bot-soak/services/soakRound";

const loadLevel = (file: string, folder = "levels"): LevelDefinition => {
  const result = parseLevelFile(readFileSync(`public/${folder}/${file}`, "utf8"));
  if (!result.ok) throw new Error(`${file} does not import`);
  return result.level;
};

/** Seconds of a match here: a whole round, short enough for a busy machine. */
const MATCH_SECONDS = 40;

const loaded = loadLevel("start-arena.html");
const startArena: LevelDefinition = {
  ...loaded,
  settings: { ...loaded.settings, matchDurationS: MATCH_SECONDS },
};
const sum = (values: readonly number[]): number => values.reduce((total, n) => total + n, 0);

describe("bot round", () => {
  it("should pick up weapons and deal damage without trouble when two bots play a full round", () => {
    const round = playSoakRound({ level: startArena, seed: 1, bots: 2, skill: 0.7 });
    expect(round.seconds).toBeCloseTo(MATCH_SECONDS, 0);
    expect(sum(Object.values(round.pickups))).toBeGreaterThan(0);
    expect(sum(Object.values(round.attacks).map((tally) => tally.damage))).toBeGreaterThan(0);
    expect(round.problems.filter((problem) => problem.kind !== "stuck")).toEqual([]);
    expect(sum(round.scores)).toBe(
      round.points.orbs + round.points.knockouts - round.points.penalties
    );
  });

  it("should play the same round again when the seed is the same", () => {
    const args = { level: startArena, bots: 2, skill: 0.7, maxSeconds: 15 };
    const first = playSoakRound({ ...args, seed: 3 });
    expect(playSoakRound({ ...args, seed: 3 })).toEqual(first);
    expect(playSoakRound({ ...args, seed: 4 })).not.toEqual(first);
  });

  it("should pick up weapons and deal damage without getting stuck when the level has planets", () => {
    const level = loadLevel("planet-test-level.html", "level-kit/v2");
    const round = playSoakRound({ level, seed: 1, bots: 2, skill: 0.5, maxSeconds: 40 });
    expect(sum(Object.values(round.pickups))).toBeGreaterThan(0);
    expect(sum(Object.values(round.attacks).map((tally) => tally.damage))).toBeGreaterThan(0);
    expect(round.problems).toEqual([]);
  });
});
