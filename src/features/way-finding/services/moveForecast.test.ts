import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import { downAt } from "@/shared/utils/localDown";
import type { Rect } from "@/shared/types/gameGeometry.types";
import {
  buildTerrainFromLevel,
  clearCrater,
  type TerrainGrid,
} from "@/features/arena/api/arenaApi";
import type { LevelDefinition, LevelMover } from "@/features/level/api/levelApi";
import {
  FULL_JUMP_HOLD,
  STILL,
  forecastMove,
  footingAt,
  landingBelow,
  partsNear,
  pullAt,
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

describe("around planets", () => {
  const big = { x: 400, y: 400, radius: 150, pull: 1 };
  const small = { x: 800, y: 400, radius: 100, pull: 1 };
  const drain = { x: 620, y: 700, radius: 30, pull: 1, isDrain: true };
  const world = { ...tunables.world, sources: [big, small, drain] };
  const round = { ...tunables, world };
  const grid = buildTerrainFromLevel({
    formatVersion: 1,
    meta: { levelId: "planets", title: "Planets" },
    settings: { cellSize: 4, gravity: 1 },
    worldSize: { w: 1200, h: 800 },
    terrain: [big, small].map(({ x, y, radius }) => ({
      shape: { type: "circle", cx: x, cy: y, r: radius },
      materialId: "earth",
    })),
    spawns: [{ x: 400, y: 240 }],
    drops: [],
    collectibles: [],
    bounds: { x: 0, y: 0, w: 1200, h: 800 },
  });
  // Space is open on every side of a planet level.
  const space = { x: -4000, y: -4000, w: 9000, h: 9000 };
  const around = worldOf(grid, { tunables: round, killZone: space });
  const under = { x: big.x, y: big.y + big.radius, down: { x: 0, y: -1 } };
  const jump = { ...STILL, jumpSpeed: tunables.player.jumpSpeed, jumpHold: FULL_JUMP_HOLD };

  it("should come down where it stood when it jumps on the underside of a lone planet", () => {
    const start = { ...under, vx: 0, vy: 0, grounded: true };
    const lone = { ...tunables, world: { ...world, sources: [big] } };
    const end = forecastMove(start, jump, { world: { ...around, tunables: lone }, watch });
    expect(end.lethal).toBe(false);
    expect(end.span.maxY).toBeGreaterThan(under.y + 100);
    expect(Math.hypot(end.x - under.x, end.y - under.y)).toBeLessThan(80);
    expect(end.down.y).toBeLessThan(-0.8);
  });

  it("should call a fall into a drain lethal and one just past it a near miss", () => {
    /** From the edge of the hole, let go or thrown away from it. */
    const fromEdge = (vy: number) =>
      forecastMove(
        { x: drain.x - 30, y: drain.y, down: { x: 1, y: 0 }, vx: 0, vy, grounded: false },
        STILL,
        { world: around, watch }
      );
    expect(fromEdge(0).lethal).toBe(true);
    expect(fromEdge(-1200)).toMatchObject({ lethal: false, nearMiss: true });
  });

  it("should find a way from one planet's underside to the top of the other", () => {
    const source = { terrain: grid, killZone: space, tunables: round, resets: [] };
    let map = routeMapOf({ ...source, timeSeconds: 0 });
    for (let step = 1; step < 900; step += 1) map = routeMapOf({ ...source, timeSeconds: step });
    const goal = { at: { x: small.x, y: small.y - small.radius - 14 }, touch: true };
    const seconds = routeTo(map, goal).from({ x: under.x, y: under.y, part: -1 });
    expect(seconds).not.toBeNull();
    expect(seconds!).toBeLessThan(6);
  });

  it("should read nearly the round's own pull off its table", () => {
    for (let i = 0; i < 200; i += 1) {
      const at = { x: (i * 197) % 1200, y: (i * 89) % 800 };
      const [exact, read] = [downAt(world, at), pullAt(world, at)];
      const isOnGround = [big, small].some(
        ({ x, y, radius }) => Math.hypot(at.x - x, at.y - y) < radius
      );
      // Where pulls cancel the way down turns within a few units.
      if (isOnGround || exact.strength < 0.2 * tunables.world.gravity) continue;
      expect(exact.x * read.x + exact.y * read.y).toBeGreaterThan(0.98);
    }
  });

  it("should tell where a drop lands around a planet, and that one goes down the drain", () => {
    const landed = landingBelow(grid, { x: 150, y: 400 }, world);
    expect(landed!.x).toBeGreaterThan(big.x - big.radius - 8);
    expect(landed!.y).toBeCloseTo(400, -2);
    expect(landingBelow(grid, { x: drain.x, y: drain.y + 50 }, world)).toBeNull();
  });
});

describe("streams on the way", () => {
  const islands = [
    { x: 0, y: 600, w: 200, h: 40 },
    { x: 1000, y: 600, w: 200, h: 40 },
  ];
  // From over the left island to over the right one, a jump above the ground.
  const river = {
    points: Array.from({ length: 81 }, (_, i) => ({ x: 60 + i * 13.5, y: 500 })),
    closed: false,
    width: 90,
    speed: 1,
    colorId: "milk",
  };
  const flowing = { ...tunables, world: { ...tunables.world, streams: [river] } };
  const terrain = terrainOf(islands);
  const world = worldOf(terrain, { tunables: flowing });
  const jump = { ...STILL, jumpSpeed: tunables.player.jumpSpeed, jumpHold: FULL_JUMP_HOLD };
  const aboard = { x: 600, y: 514, vx: 420, vy: 0, grounded: false, carried: true };

  it("should end a jump into a stream as a ride, and run on under it when it stays down", () => {
    const feet = { x: 100, y: 600, vx: 0, vy: 0, grounded: true };
    const end = forecastMove(feet, jump, { world, watch });
    expect(end).toMatchObject({ lethal: false, footing: null });
    expect(end.ride!.y).toBeCloseTo(500, -2);
    const run = { ...STILL, moveX: 1, walkSeconds: 0.2 };
    expect(forecastMove(feet, run, { world, watch }).ride).toBeNull();
  });

  it("should let go of a blob that crouches or jumps out, to its fate", () => {
    expect(forecastMove(aboard, STILL, { world, watch }).ride).not.toBeNull();
    const sunk = forecastMove(aboard, { ...STILL, sinks: true }, { world, watch });
    expect(sunk).toMatchObject({ ride: null, lethal: true });
    const over = { ...aboard, x: 1050 };
    const landed = forecastMove(over, { ...STILL, sinks: true }, { world, watch });
    expect(landed).toMatchObject({ ride: null, lethal: false });
    expect(Math.abs(landed.y - 600)).toBeLessThan(3);
  });

  it("should find the way over a gap no jump crosses when a stream leads across, and a dearer one back against it", () => {
    const mapOf = (rules: typeof tunables): RouteMap => {
      const source = { terrain: terrainOf(islands), killZone, tunables: rules, resets: [] };
      let map = routeMapOf({ ...source, timeSeconds: 0 });
      for (let step = 1; step < 400; step += 1) map = routeMapOf({ ...source, timeSeconds: step });
      return map;
    };
    const left = { x: 100, y: 600, part: -1 };
    const right = { x: 1100, y: 600, part: -1 };
    const goalAt = ({ x }: { x: number }) => ({ at: { x, y: 586 }, touch: true });
    const map = mapOf(flowing);
    const across = routeTo(map, goalAt(right));
    expect(across.from(left)!).toBeLessThan(5);
    expect(across.riding({ x: 600, y: 500 })!).toBeLessThan(across.from(left)!);
    // Headbutt after headbutt upstream: it can be done, but the flow takes most of it back.
    const back = routeTo(map, goalAt(left)).from(right);
    expect(back!).toBeGreaterThan(across.from(left)! + 1);
    expect(routeTo(mapOf(tunables), goalAt(right)).from(left)).toBeNull();
  });

  it("should reach a pickup on the stream by riding past it", () => {
    const source = { terrain: terrainOf(islands), killZone, tunables: flowing, resets: [] };
    let map = routeMapOf({ ...source, timeSeconds: 0 });
    for (let step = 1; step < 400; step += 1) map = routeMapOf({ ...source, timeSeconds: step });
    const route = routeTo(map, { at: { x: 600, y: 500 }, touch: true });
    expect(route.from({ x: 100, y: 600, part: -1 })!).toBeLessThan(3);
    // Flowing toward it is quicker than having to come back to it.
    expect(route.riding({ x: 300, y: 500 })!).toBeLessThan(route.riding({ x: 900, y: 500 })!);
  });
});
