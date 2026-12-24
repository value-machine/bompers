import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import type { Rect } from "@/shared/types/gameGeometry.types";
import {
  buildTerrainFromLevel,
  clearCrater,
  type TerrainGrid,
} from "@/features/arena/api/arenaApi";
import type { LevelDefinition, LevelMover } from "@/features/level/api/levelApi";
import {
  STILL,
  forecastMove,
  footingAt,
  partsNear,
  routeMapOf,
  routeTo,
  staticTerrain,
  type ForecastWorld,
  type RouteMap,
} from "@/features/way-finding/api/wayFindingApi";

const tunables = DEFAULT_GAME_TUNABLES;
const killZone = { x: -500, y: -900, w: 2200, h: 1700 };

function terrainOf(rects: readonly Rect[], movers: readonly LevelMover[] = []): TerrainGrid {
  const level: LevelDefinition = {
    formatVersion: 1,
    meta: { levelId: "ways", title: "Ways" },
    settings: { cellSize: 4, gravity: 1 },
    worldSize: { w: 1200, h: 800 },
    terrain: rects.map((rect) => ({ shape: { type: "rect", ...rect }, materialId: "earth" })),
    movers: [...movers],
    spawns: [{ x: 100, y: 600 }],
    drops: [],
    collectibles: [],
    bounds: { x: 0, y: 0, w: 1200, h: 800 },
  };
  return buildTerrainFromLevel(level);
}

const worldOf = (terrain: TerrainGrid, extra: Partial<ForecastWorld> = {}): ForecastWorld => ({
  terrain: staticTerrain(terrain),
  killZone,
  tunables,
  grip: 1,
  chill: 0,
  parts: partsNear(terrain.movers, { x: 500, y: 600 }, 400),
  safeFor: 1.4,
  poses: { startsAt: 0, steps: [] },
  resets: [],
  ...extra,
});

const watch = { x: 0, y: 0 };
const floor = { x: 0, y: 600, w: 600, h: 40 };

describe("move forecast", () => {
  it("should see the crush coming when a part slides at a blob against a wall", () => {
    const wall = { x: 600, y: 400, w: 40, h: 240 };
    const crusher = { x: 200, y: 520, w: 80, h: 80 };
    const terrain = terrainOf(
      [floor, wall, crusher],
      [
        {
          terrainIndices: [2],
          pivot: { x: 240, y: 560 },
          motion: { kind: "slide", offset: { x: 320, y: 0 }, periodS: 3, phase: 0 },
        },
      ]
    );
    const start = { x: 560, y: 600, vx: 0, vy: 0, grounded: true };
    const stand = (startsAt: number) => {
      const poses = { startsAt, steps: [] };
      return forecastMove(start, STILL, { world: worldOf(terrain, { poses }), watch });
    };
    expect(stand(0.8).crushedLater).toBe(true);
    // Just past its far end it slides away again.
    expect(stand(1.6).crushedLater).toBe(false);
  });

  it("should climb a shaft too high for a jump when the move jumps from wall to wall", () => {
    const shaft = [
      { x: 200, y: 100, w: 40, h: 400 },
      { x: 360, y: 200, w: 40, h: 400 },
      { x: 400, y: 200, w: 800, h: 40 },
    ];
    const world = worldOf(terrainOf([floor, ...shaft]));
    const start = { x: 300, y: 600, vx: 0, vy: 0, grounded: true };
    const jump = { ...STILL, moveX: 1, jumpSpeed: tunables.player.jumpSpeed, jumpHold: 0.65 };
    expect(forecastMove(start, jump, { world, watch }).y).toBeGreaterThan(590);
    expect(forecastMove(start, { ...jump, climbs: "across" }, { world, watch }).y).toBeCloseTo(
      200,
      -1
    );
  });

  it("should go on from a headbutt reset when it flies through it with a spent headbutt", () => {
    const reset = { id: 7, x: 760, y: 560 };
    const world = worldOf(terrainOf([floor]), { resets: [reset] });
    const start = { x: 580, y: 575, vx: 0, vy: 0, grounded: false };
    const plan = { ...STILL, dive: { after: 0, direction: { x: 1, y: 0 } } };
    const end = forecastMove(start, plan, { world, watch });
    expect(end.reset?.id).toBe(7);
    expect(end.lethal).toBe(false);
    expect(forecastMove(start, plan, { world: worldOf(terrainOf([floor])), watch }).lethal).toBe(
      true
    );
  });

  it("should call a landing a near miss when it only just reaches the ground across a gap", () => {
    const far = (x: number) => ({ x, y: 600, w: 1200 - x, h: 40 });
    const start = { x: 580, y: 600, vx: 340, vy: 0, grounded: true };
    const jump = { ...STILL, moveX: 1, jumpSpeed: tunables.player.jumpSpeed, jumpHold: 0.65 };
    const land = (x: number) =>
      forecastMove(start, jump, { world: worldOf(terrainOf([floor, far(x)])), watch });
    const reach = land(700).x;
    expect(land(700)).toMatchObject({ lethal: false, nearMiss: false });
    const edge = Math.floor((reach - 40) / 4) * 4;
    const close = [0, 8, 16, 24, 32, 40].map((by) => land(edge + by)).filter((end) => !end.lethal);
    expect(close.some((end) => end.nearMiss)).toBe(true);
  });
});

/** The map once every link is found. */
function grownMap(terrain: TerrainGrid, from = 0): RouteMap {
  const at = (timeSeconds: number) =>
    routeMapOf({ terrain, killZone, tunables, resets: [], timeSeconds });
  for (let step = 1; step < 3000; step += 1) at(from + step / 120);
  return at(from + 30);
}

describe("route map", () => {
  const ledge = { x: 700, y: 40, w: 300, h: 40 };
  const goal = { at: { x: 850, y: 26 }, touch: false };
  const onFloor = { x: 320, y: 600, part: -1 };

  it("should lead over a lift when the goal is out of reach of a jump", () => {
    const lift = { x: 610, y: 600, w: 80, h: 24 };
    const mover: LevelMover = {
      terrainIndices: [2],
      pivot: { x: 650, y: 612 },
      motion: { kind: "slide", offset: { x: 0, y: -480 }, periodS: 6, phase: 0 },
    };
    const without = grownMap(terrainOf([floor, ledge]));
    expect(routeTo(without, goal).from(onFloor)).toBeNull();
    const seconds = routeTo(grownMap(terrainOf([floor, ledge, lift], [mover])), goal).from(onFloor);
    expect(seconds).toBeGreaterThan(1);
    expect(seconds).toBeLessThan(12);
  });

  it("should forget a way when a crater takes the ground it led over", () => {
    const terrain = terrainOf([floor, { x: 600, y: 600, w: 600, h: 40 }]);
    const far = { at: { x: 1100, y: 586 }, touch: false };
    const before = routeTo(grownMap(terrain), far).from(onFloor);
    expect(before).toBeGreaterThan(0);
    for (let x = 440; x <= 1040; x += 40) {
      clearCrater(terrain, { x, y: 620, reach: 60, shape: "round" });
    }
    expect(routeTo(grownMap(terrain, 40), far).from(onFloor)).toBeNull();
  });

  it("should know the part under the feet when a blob stands on one", () => {
    const terrain = terrainOf([floor]);
    expect(footingAt(terrain, { x: 100, y: 600 })).toEqual({ x: 100, y: 600, part: -1 });
  });
});
