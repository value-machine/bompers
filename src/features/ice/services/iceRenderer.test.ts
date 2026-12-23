import type { Graphics } from "pixi.js";
import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import {
  belowLipRegion,
  buildTerrainFromLevel,
  clearCrater,
  markedRegion,
  setSampleFrozen,
  surfaceTiles,
  terrainContour,
  type MaskShapes,
  type TerrainGrid,
} from "@/features/arena/api/arenaApi";
import type { LevelDefinition } from "@/features/level/api/levelApi";
import { createIceView, syncIceView, type IceFrame } from "@/features/ice/services/iceRenderer";
import { frostGloss, type GridBlock } from "@/features/ice/services/iceShapes";
import { createIceState } from "@/features/ice/services/iceSim";

// A stone floor and one cardboard part (piece 1) that slides up 60.
const level: LevelDefinition = {
  formatVersion: 2,
  meta: { levelId: "f", title: "F" },
  settings: { cellSize: 4, gravity: 1 },
  worldSize: { w: 600, h: 300 },
  terrain: [
    { shape: { type: "rect", x: 0, y: 200, w: 600, h: 40 }, materialId: "stone" },
    { shape: { type: "rect", x: 240, y: 100, w: 120, h: 40 }, materialId: "cardboard" },
  ],
  movers: [
    {
      motion: { kind: "slide", offset: { x: 0, y: -60 }, periodS: 4, phase: 0 },
      pivot: { x: 300, y: 120 },
      terrainIndices: [1],
    },
  ],
  spawns: [],
  drops: [],
  collectibles: [],
  bounds: { x: 0, y: 0, w: 600, h: 300 },
};

const frameOf = (terrain: TerrainGrid): IceFrame => ({
  ice: createIceState(terrain),
  terrain,
  players: [],
  blob: DEFAULT_GAME_TUNABLES.ice.blob,
  freezeRay: DEFAULT_GAME_TUNABLES.combat.freezeRay,
  nowMs: 0,
  timeSeconds: 0,
  zoom: 1,
});

/** The part frozen all over, and the frame the renderer gets. */
function frozenPart() {
  const terrain = buildTerrainFromLevel(level);
  const field = terrain.movers[0]!.field;
  field.cells.forEach((slot, index) => {
    if (slot !== 0) setSampleFrozen(field, index, true);
  });
  return { terrain, frame: frameOf(terrain) };
}

describe("frost layers per body (mover-materials lap 2b)", () => {
  it("should draw a frozen part's frost in the part's own layer and none on the terrain's", () => {
    const { frame } = frozenPart();
    const view = createIceView();
    syncIceView(view, frame);
    expect(view.grounds).toHaveLength(2);
    expect(view.grounds[1]!.frostLip.getLocalBounds().width).toBeGreaterThan(100);
    expect(view.grounds[0]!.frostLip.getLocalBounds().width).toBe(0);
  });

  it("should move the part's frost layer with the part when the part's pose changes", () => {
    const { terrain, frame } = frozenPart();
    const view = createIceView();
    syncIceView(view, frame);
    const layer = view.grounds[1]!.layer;
    expect(layer.position.y - layer.pivot.y).toBeCloseTo(0, 6);
    terrain.movers[0]!.pose = { dx: 0, dy: -60, angle: 0 };
    syncIceView(view, frame);
    expect(layer.position.y - layer.pivot.y).toBeCloseTo(-60, 6);
  });
});

/** Freezes (or thaws) the solid samples within `reach` samples of (cx, cy). */
function freezeRound(terrain: TerrainGrid, at: { cx: number; cy: number }, frozen = true): void {
  for (let dy = -9; dy <= 9; dy += 1) {
    for (let dx = -9; dx <= 9; dx += 1) {
      const index = (at.cy + dy) * terrain.widthCells + at.cx + dx;
      if (Math.hypot(dx, dy) <= 9) setSampleFrozen(terrain, index, frozen);
    }
  }
}

/** Two frozen patches over tile borders (one meets a crater) on the cardboard slab. */
function frozenGround() {
  const slab = { type: "rect", x: 20, y: 60, w: 760, h: 180 } as const;
  const terrain = buildTerrainFromLevel({
    ...level,
    worldSize: { w: 800, h: 300 },
    terrain: [{ shape: slab, materialId: "cardboard" }],
    movers: [],
  });
  clearCrater(terrain, { x: 150, y: 70, reach: 30, shape: "round" });
  freezeRound(terrain, { cx: 31, cy: 31 });
  freezeRound(terrain, { cx: 128, cy: 18 });
  return terrain;
}

type Shape = { points?: number[]; x?: number; y?: number; width?: number; height?: number };

/** The corner points of everything a graphics object draws, rounded to a thousandth, sorted. */
const drawnShapes = (g: Graphics | undefined): string[] =>
  (g?.context.instructions ?? [])
    .flatMap(({ data }) => ("path" in data ? data.path.shapePath.shapePrimitives : []))
    .map(({ shape }) => {
      const { points, x = 0, y = 0, width = 0, height = 0 } = shape as Shape;
      return (points ?? [x, y, width, height]).map((v) => v.toFixed(3)).join(" ");
    })
    .sort();

const contourShapes = ({ rects, pieces }: MaskShapes): string[] =>
  [...rects.map(({ x, y, w, h }) => [x, y, w, h]), ...pieces]
    .map((points) => points.map((v) => v.toFixed(3)).join(" "))
    .sort();

/** Every tile's drawing equals the same cells marched from the region of all the frozen samples. */
function expectWholeMarch(terrain: TerrainGrid, view: ReturnType<typeof createIceView>): number {
  const all = [...terrain.frozen.keys()].filter((index) => terrain.frozen[index] === 1);
  const region = markedRegion(terrain, all)!;
  const below = belowLipRegion(terrain, region, "region");
  let filled = 0;
  surfaceTiles(terrain).forEach((cells, id) => {
    const drawn = view.grounds[0]!.tiles[id]!.drawn;
    const lip = contourShapes(terrainContour(terrain, { grow: 0, region, cells }));
    const body = contourShapes(terrainContour(terrain, { grow: 0, region: below, cells }));
    expect(drawnShapes(drawn?.lip)).toEqual(lip);
    expect(drawnShapes(drawn?.body)).toEqual(body);
    if (lip.length > 0) filled += 1;
  });
  const { widthCells } = terrain;
  const blocks = new Map<number, GridBlock>();
  for (const index of all) {
    const bx = Math.floor((index % widthCells) / 2);
    const by = Math.floor(Math.floor(index / widthCells) / 2);
    blocks.set(by * widthCells + bx, { bx, by });
  }
  const streaks = frostGloss(blocks, { size: terrain.cellSize * 2, stride: widthCells });
  const glosses = view.grounds[0]!.tiles.flatMap((tile) => drawnShapes(tile.drawn?.gloss));
  const lines = streaks.map(({ a, b }) => [a.x, a.y, b.x, b.y].map((v) => v.toFixed(3)).join(" "));
  expect(glosses.sort()).toEqual(lines.sort());
  expect(lines.length).toBeGreaterThan(3);
  return filled;
}

describe("frost in surface tiles (perf-benchmark D1)", () => {
  it("should draw exactly what one march over all the frozen ground draws when patches cross tiles", () => {
    const terrain = frozenGround();
    const view = createIceView();
    syncIceView(view, frameOf(terrain));
    expect(expectWholeMarch(terrain, view)).toBeGreaterThan(3);
  });

  it("should still match the whole march when patches grow, thaw and are cut after the first draw", () => {
    const terrain = frozenGround();
    const view = createIceView();
    const sync = () => syncIceView(view, frameOf(terrain));
    sync();
    freezeRound(terrain, { cx: 63, cy: 40 });
    sync();
    expectWholeMarch(terrain, view);
    freezeRound(terrain, { cx: 31, cy: 31 }, false);
    clearCrater(terrain, { x: 63 * 4, y: 32 * 4, reach: 40, shape: "round" });
    sync();
    expectWholeMarch(terrain, view);
  });

  it("should redraw only the tiles around the change when one patch grows", () => {
    const terrain = frozenGround();
    const view = createIceView();
    syncIceView(view, frameOf(terrain));
    const { tiles } = view.grounds[0]!;
    const keys = tiles.map((tile) => tile.key);
    freezeRound(terrain, { cx: 80, cy: 45 });
    syncIceView(view, frameOf(terrain));
    const redrawn = tiles.filter((tile, i) => tile.key !== keys[i]);
    expect(redrawn.length).toBeGreaterThan(0);
    // Changes are known per terrain chunk, so the patch's tile and its neighbours; never the far ones.
    expect(redrawn.length).toBeLessThanOrEqual(9);
    expect(redrawn.every(({ cells }) => cells.maxX >= 60 && cells.minX <= 100)).toBe(true);
  });
});
