import { Container, Graphics } from "pixi.js";
import { GAME_PALETTE } from "@/shared/config/gamePalette";
import { inkColor } from "@/shared/utils/debugInk";
import type { OutlineRing } from "@/shared/utils/contourRings";
import { outlineWidth } from "@/shared/utils/outlineWidth";
import {
  EMPTY_CELL,
  belowLipRegion,
  bodyGrids,
  boxFrostVersion,
  createPoseLayer,
  drawContour,
  markedRegion,
  overlayTiles,
  placePoseLayer,
  redrawStaleTiles,
  terrainContour,
  type MoverBody,
  type OverlayTile,
  type SampleBox,
  type TerrainGrid,
} from "@/features/arena/api/arenaApi";
import {
  breathShape,
  breathStroke,
  frostGloss,
  type BreathShape,
  type Disc,
  type GridBlock,
} from "@/features/ice/services/iceShapes";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import type { PlayerState } from "@/features/player/api/playerApi";
import { drawBlobIce } from "@/features/ice/services/blobIceRenderer";
import type { IceState } from "@/features/ice/types/ice.types";

/**
 * Ice layers (owner, ice-element D4, D9; DESIGN_LANGUAGE § 1 Effects, § 2 slippery cue).
 * - Over the terrain: frozen ground in the ice colours, in the terrain's own shape
 *   (element-overlay-shape D1): the terrain's contour limited to the frozen samples, lighter
 *   along its top (the lip) and with a few gloss streaks. It sits inside the terrain's own ink
 *   line, so it needs none. Drawn in the terrain's surface tiles (perf-benchmark D1): a tile is
 *   redrawn only when the frozen flags or the terrain it reads change, so a ray costs the ground
 *   it is freezing, not the box around all the ice. Every
 *   body of the arena has its own frost layers (mover-materials lap 2b): a moving part's are
 *   drawn in the part's frame and follow its pose, so the ice rides and turns with the part.
 * - Above the players: each freeze ray as a cold breath ("Cold breath", owner D9), ink first and
 *   colour on top: a thin neck, a rolling head where it lands, snow specks; the head lets go as a
 *   few rising puffs when the ray stops.
 * All render only: nothing here feeds back into the sim.
 */
export interface IceView {
  /** Frozen ground: add right above the terrain. */
  terrainLayer: Container;
  /** Freeze rays: add above the players. */
  beamLayer: Container;
  /** One set of frost layers per body, in the arena's body order; made when first drawn. */
  grounds: FrostView[];
  /** Ice blocks around frozen blobs and their moments, under the rays. */
  blocks: Graphics;
  beams: Graphics;
}

/** The frozen ground of one body. */
interface FrostView {
  /** Holds the layers; a moving part's follows its pose (the arena's pose layer). */
  layer: Container;
  /** The tiles' whole shapes in the lip colour, their bodies one sample lower, gloss on top. */
  frostLip: Container;
  frostBody: Container;
  frost: Container;
  /** The body's surface tiles; made when the body is first drawn. */
  tiles: FrostTile[];
  /** The body's `frozenVersion` and `shapeVersion` the frost was drawn at. */
  frostVersion: number;
  frostShapeVersion: number;
}

type FrostTile = OverlayTile<{ lip: Graphics; body: Graphics; gloss: Graphics }>;

export interface IceFrame {
  ice: IceState;
  terrain: TerrainGrid;
  /** Players in play (the ice blocks are drawn over them). */
  players: readonly PlayerState[];
  /** `ice.blob` tunables (how full the chill is, how long a moment shows). */
  blob: GameTunables["ice"]["blob"];
  /** `combat.freezeRay` tunables (a puff's reach, how long a burst shows). */
  freezeRay: GameTunables["combat"]["freezeRay"];
  /** Render clock, ms (the breath's roll and specks only). */
  nowMs: number;
  /** Sim time, seconds (when a breath started and stopped). */
  timeSeconds: number;
  /** Camera zoom this frame (outline width clamp). */
  zoom: number;
}

const COLORS = GAME_PALETTE.ice;
const INK = inkColor("ice");

/** One body's frost layers; a moving part's sit in its rest pose inside a pose layer. */
function createFrostView(mover: MoverBody | undefined): FrostView {
  const frostLip = new Container({ label: "ice-frost-lip" });
  const frostBody = new Container({ label: "ice-frost-body" });
  const frost = new Container({ label: "ice-frost-gloss" });
  const layer = mover
    ? createPoseLayer(mover, "ice-on-part")
    : new Container({ label: "ice-on-terrain" });
  const parts = [frostLip, frostBody, frost];
  // A part's field starts at its origin in the rest pose.
  if (mover) for (const g of parts) g.position.set(mover.origin.x, mover.origin.y);
  layer.addChild(...parts);
  return { layer, frostLip, frostBody, frost, tiles: [], frostVersion: -1, frostShapeVersion: -1 };
}

export function createIceView(): IceView {
  const beams = new Graphics({ label: "freeze-rays" });
  const terrainLayer = new Container({ label: "ice" });
  const beamLayer = new Container({ label: "freeze-ray" });
  const blocks = new Graphics({ label: "ice-blocks" });
  beamLayer.addChild(blocks, beams);
  return { terrainLayer, beamLayer, blocks, grounds: [], beams };
}

/** The frost view of body `body`, made the first time that body is drawn. */
function frostView(view: IceView, terrain: TerrainGrid, body: number): FrostView {
  const known = view.grounds[body];
  if (known) return known;
  const made = createFrostView(terrain.movers[body - 1]);
  view.grounds[body] = made;
  view.terrainLayer.addChild(made.layer);
  return made;
}

/**
 * The samples a tile reads: its cells' corners, the row above them for the lip, one more all
 * round for how marked their neighbours are (`markedRegion`), and the blocks around the tile's own
 * for the gloss (`frostGloss`).
 */
const frostTileReads = (cells: SampleBox): SampleBox => ({
  minX: cells.minX - 2,
  minY: cells.minY - 2,
  maxX: cells.maxX + 3,
  maxY: cells.maxY + 3,
});

/** The frozen solid samples in a box. */
function frozenSamples(terrain: TerrainGrid, box: SampleBox): number[] {
  const frozen: number[] = [];
  const minX = Math.max(0, box.minX);
  const maxX = Math.min(terrain.widthCells - 1, box.maxX);
  const maxY = Math.min(terrain.heightCells - 1, box.maxY);
  for (let cy = Math.max(0, box.minY); cy <= maxY; cy += 1) {
    const row = cy * terrain.widthCells;
    for (let index = row + minX; index <= row + maxX; index += 1) {
      if (terrain.frozen[index] === 1 && terrain.cells[index] !== EMPTY_CELL) frozen.push(index);
    }
  }
  return frozen;
}

/** The 2 × 2 blocks that hold a frozen sample, by `by * widthCells + bx`. */
function frozenBlocks(terrain: TerrainGrid, frozen: readonly number[]): Map<number, GridBlock> {
  const blocks = new Map<number, GridBlock>();
  for (const index of frozen) {
    const bx = Math.floor((index % terrain.widthCells) / 2);
    const by = Math.floor(Math.floor(index / terrain.widthCells) / 2);
    const key = by * terrain.widthCells + bx;
    if (!blocks.has(key)) blocks.set(key, { bx, by });
  }
  return blocks;
}

/**
 * A tile's graphics, made when ice first reaches it. Second copy: `fireBody.ts` `tileGraphics` (and
 * the clearing of an empty tile); a third tiled layer extracts both next to `overlayTiles`.
 */
function tileGraphics(view: FrostView, tile: FrostTile) {
  if (tile.drawn) return tile.drawn;
  tile.drawn = { lip: new Graphics(), body: new Graphics(), gloss: new Graphics() };
  view.frostLip.addChild(tile.drawn.lip);
  view.frostBody.addChild(tile.drawn.body);
  view.frost.addChild(tile.drawn.gloss);
  return tile.drawn;
}

/** Draws one tile's piece of the frost: its shape in the lip colour, its body and its gloss. */
function drawFrostTile(view: FrostView, terrain: TerrainGrid, tile: FrostTile): void {
  const { cells } = tile;
  const frozen = frozenSamples(terrain, tile.reads);
  const region = markedRegion(terrain, frozen);
  if (!region) {
    for (const g of Object.values(tile.drawn ?? {})) g.clear();
    return;
  }
  const g = tileGraphics(view, tile);
  drawContour(g.lip, terrainContour(terrain, { grow: 0, region, cells }), COLORS.lip);
  // The shape without its top sample row: drawn over the whole shape, it leaves the lip.
  const below = belowLipRegion(terrain, region, "region");
  drawContour(g.body, terrainContour(terrain, { grow: 0, region: below, cells }), COLORS.body);
  drawGloss(g.gloss, terrain, { frozen, cells });
}

/** The gloss streaks of the blocks whose first sample is one of the tile's cells. */
function drawGloss(
  g: Graphics,
  terrain: TerrainGrid,
  tile: { frozen: readonly number[]; cells: SampleBox }
): void {
  g.clear();
  const { cells } = tile;
  const size = terrain.cellSize * 2;
  const owns = ({ bx, by }: GridBlock): boolean =>
    bx * 2 >= cells.minX && bx * 2 <= cells.maxX && by * 2 >= cells.minY && by * 2 <= cells.maxY;
  const blocks = frozenBlocks(terrain, tile.frozen);
  const gloss = frostGloss(blocks, { size, stride: terrain.widthCells, owns });
  for (const { a, b } of gloss) g.moveTo(a.x, a.y).lineTo(b.x, b.y);
  if (gloss.length > 0) {
    g.stroke({ width: size * 0.22, color: COLORS.gloss, alpha: 0.6, cap: "round" });
  }
}

/** Redraws the tiles whose frozen flags or terrain changed. */
function syncFrost(view: FrostView, terrain: TerrainGrid): void {
  if (
    view.frostVersion === terrain.frozenVersion &&
    view.frostShapeVersion === terrain.shapeVersion
  )
    return;
  view.frostVersion = terrain.frozenVersion;
  view.frostShapeVersion = terrain.shapeVersion;
  if (view.tiles.length === 0) view.tiles = overlayTiles(terrain, frostTileReads);
  redrawStaleTiles(view.tiles, {
    keyOf: (tile) => String(boxFrostVersion(terrain, tile.reads)),
    draw: (tile) => drawFrostTile(view, terrain, tile),
  });
}

/** Adds each disc to the pending shapes; returns whether there was any. */
function discs(g: Graphics, list: readonly Disc[], look: { grow?: number; scale?: number }) {
  for (const d of list) g.circle(d.x, d.y, d.r * (look.scale ?? 1) + (look.grow ?? 0));
  return list.length > 0;
}

/** Adds each ring as a polygon to the pending shapes; returns whether there was any. */
function rings(g: Graphics, list: readonly OutlineRing[]): boolean {
  for (const ring of list) g.poly(ring.points, ring.closed);
  return list.length > 0;
}

/**
 * One breath: its single outline in the shared ink stroke (twice the outline width, under the
 * fill, so one band of the same width shows everywhere), then the ice fill, the lighter inside
 * and the specks.
 */
function drawBreath(
  g: Graphics,
  shape: BreathShape,
  look: { ink: number; stroke: ReturnType<typeof breathStroke> }
): void {
  const { ink } = look;
  if (rings(g, shape.outline)) g.stroke(look.stroke);
  if (discs(g, shape.specks, { grow: ink * 0.6 })) g.fill(INK);
  if (rings(g, shape.outline)) g.fill(COLORS.body);
  if (rings(g, shape.inner)) g.fill(COLORS.lip);
  if (discs(g, shape.specks, {})) g.fill(COLORS.gloss);
}

/** Draws every freeze ray's puffs in flight, held or let go (the sim's own particles). */
function drawSprays(view: IceView, frame: IceFrame, ink: number): void {
  const stroke = breathStroke(frame.zoom);
  for (const spray of frame.ice.sprays) {
    const shape = breathShape(spray, {
      timeSeconds: frame.timeSeconds,
      length: frame.freezeRay.length,
      burstSeconds: frame.freezeRay.burstSeconds,
    });
    drawBreath(view.beams, shape, { ink, stroke });
  }
}

export function syncIceView(view: IceView, frame: IceFrame): void {
  bodyGrids(frame.terrain).forEach((grid, body) => {
    const frost = frostView(view, frame.terrain, body);
    const mover = frame.terrain.movers[body - 1];
    if (mover) placePoseLayer(frost.layer, mover);
    syncFrost(frost, grid);
  });
  const ink = outlineWidth("effect", frame.zoom).width;
  view.blocks.clear();
  drawBlobIce(view.blocks, {
    ice: frame.ice,
    players: frame.players,
    timeSeconds: frame.timeSeconds,
    blob: frame.blob,
    ink,
  });
  view.beams.clear();
  drawSprays(view, frame, ink);
}
