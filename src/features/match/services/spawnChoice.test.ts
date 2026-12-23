import { describe, expect, it } from "vitest";
import { buildTerrainFromLevel } from "@/features/arena/api/arenaApi";
import type { LevelDefinition } from "@/features/level/api/levelApi";
import { chooseSpawnIndex, spawnsOverGround } from "@/features/match/services/spawnChoice";

const spawns = [
  { x: 0, y: 0 },
  { x: 500, y: 0 },
  { x: 1000, y: 0 },
];

describe("chooseSpawnIndex", () => {
  it("should pick the spawn farthest from the only opponent when one opponent is in play", () => {
    expect(chooseSpawnIndex({ spawns, opponents: [{ x: 50, y: 0 }], slot: 0 })).toBe(2);
    expect(chooseSpawnIndex({ spawns, opponents: [{ x: 900, y: 0 }], slot: 0 })).toBe(0);
  });

  it("should maximise the distance to the nearest opponent when several are in play", () => {
    // Opponents at both ends: the middle spawn is 500 from each; the ends are 0 from one.
    const opponents = [
      { x: 0, y: 0 },
      { x: 1000, y: 0 },
    ];
    expect(chooseSpawnIndex({ spawns, opponents, slot: 0 })).toBe(1);
  });

  it("should pick the lowest index when spawns tie", () => {
    expect(chooseSpawnIndex({ spawns, opponents: [{ x: 500, y: 0 }], slot: 1 })).toBe(0);
  });

  it("should use the slot's own spawn when no opponent is in play", () => {
    expect(chooseSpawnIndex({ spawns, opponents: [], slot: 1 })).toBe(1);
    expect(chooseSpawnIndex({ spawns, opponents: [], slot: 4 })).toBe(1);
  });

  it("should return -1 when the level has no spawns", () => {
    expect(chooseSpawnIndex({ spawns: [], opponents: [], slot: 0 })).toBe(-1);
  });
});

describe("spawnsOverGround (fair-credit-respawns D4, D5)", () => {
  const bounds = { x: 0, y: 0, w: 1000, h: 400 };
  /** Stone floors spanning the given x ranges; everything else is a hole. */
  const over = (floors: readonly (readonly [number, number])[]) => {
    const level: LevelDefinition = {
      formatVersion: 2,
      meta: { levelId: "s", title: "S" },
      settings: { cellSize: 4, gravity: 1 },
      worldSize: { w: 1000, h: 400 },
      terrain: floors.map(([x, w]) => ({
        shape: { type: "rect", x, y: 300, w, h: 20 },
        materialId: "stone",
      })),
      spawns: [],
      drops: [],
      collectibles: [],
      bounds,
    };
    return { terrain: buildTerrainFromLevel(level), bounds };
  };
  const [left, middle, right] = [
    { x: 100, y: 100 },
    { x: 500, y: 100 },
    { x: 900, y: 100 },
  ];
  const points = [left, middle, right];

  it("should keep every spawn when all have ground below", () => {
    expect(spawnsOverGround(points, over([[0, 1000]]))).toEqual(points);
  });

  it("should leave out a spawn above a hole when others still have ground below", () => {
    expect(spawnsOverGround(points, over([[0, 700]]))).toEqual([left, middle]);
  });

  it("should keep the spawn nearest to the remaining ground when none has ground below", () => {
    expect(spawnsOverGround(points, over([[600, 100]]))).toEqual([middle]);
  });

  it("should keep every spawn when no ground is left at all", () => {
    expect(spawnsOverGround(points, over([]))).toEqual(points);
  });
});
