import type { Rect, Vec2 } from "@/shared/types/gameGeometry.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import { unposePoint } from "@/shared/utils/levelMotion";
import {
  boxShapeVersion,
  isSolidAt,
  moverDistanceAt,
  type MoverBody,
  type SampleBox,
  type TerrainGrid,
} from "@/features/arena/api/arenaApi";
import type {
  Footing,
  Forecast,
  ForecastStart,
  ResetPoint,
} from "@/features/way-finding/types/wayFinding.types";

/** The places on the route map: where a blob can stand, read off the terrain column by column. */

/**
 * The route map: places a blob can stand, linked by the moves that lead from one to another. The
 * links are forecasts of the same moves a bot picks from, so a route never asks for something it
 * cannot do. It is read off the level alone: no level needs notes for bots.
 *
 * One map per terrain, shared by every bot in the round, and built a few forecasts per sim step
 * (`WORK_PER_STEP`), so neither the start of a round nor a crater costs a frame. A crater makes
 * only the places and flights near it stale. It holds nothing the round or a bot depends on: it
 * can be thrown away and grows back.
 */

/** Distance between two columns of places, world units (about a blob's width). */
export const COLUMN = 32;

/** A landing this far above or below a place counts as that place (slopes, small steps). */
const SAME_LEVEL = 20;

export interface Link {
  to: number;
  /** Seconds, the wait for a moving part included. */
  cost: number;
}

/** A place to stand (on a moving part: in its rest pose), or a reset to headbutt on from. */
export interface Place extends Footing {
  alive: boolean;
  links: Link[];
  /** For a reset: the blob's state when it can headbutt again. */
  reset: { id: number; state: ForecastStart } | null;
  /** The samples its links flew through, and their version then. */
  box: SampleBox | null;
  version: number;
}

export interface RouteMap {
  terrain: TerrainGrid;
  still: TerrainGrid;
  killZone: Rect;
  tunables: GameTunables;
  resets: readonly ResetPoint[];
  places: Place[];
  /** Places on static ground per column, and per moving part. */
  columns: number[][];
  onParts: number[][];
  onResets: Map<string, number>;
  columnVersions: number[];
  /** Places whose links are still to be found. */
  queue: number[];
  /** The search for one place's links that is under way: it yields after every forecast. */
  search: Generator<void> | null;
  /** Where the look-over for craters is. */
  cursor: { column: number; place: number };
  workedAt: number;
  /** Bumps when a link or a place changes. */
  version: number;
}

export interface MapSource {
  terrain: TerrainGrid;
  killZone: Rect;
  tunables: GameTunables;
  resets: readonly ResetPoint[];
  timeSeconds: number;
}

/** The terrain without its moving parts (the same samples, not a copy). */
export const staticTerrain = (terrain: TerrainGrid): TerrainGrid =>
  terrain.movers.length === 0 ? terrain : { ...terrain, movers: [] };

/** A part whose upper side stays its upper side, so a blob can stand on it all the way round. */
const isRideable = ({ motion }: MoverBody): boolean =>
  motion.kind === "slide" || motion.kind === "path";

/** Heights at which a blob can stand in the column at `x` of `grid`. */
function standingHeights(grid: TerrainGrid, x: number, { player }: GameTunables): number[] {
  const heights: number[] = [];
  const size = grid.cellSize;
  const half = player.width / 2 - 2;
  const isFree = (y: number): boolean =>
    [0.5, 0.95].every((up) =>
      [-half, 0, half].every((dx) => !isSolidAt(grid, x + dx, y - player.height * up))
    );
  let above = false;
  for (let row = 0; row < grid.heightCells; row += 1) {
    const solid = isSolidAt(grid, x, (row + 0.5) * size);
    if (solid && !above && isFree(row * size)) heights.push(row * size);
    above = solid;
  }
  return heights;
}

export const columnBox = (map: RouteMap, column: number): SampleBox => ({
  minX: Math.floor((column * COLUMN - COLUMN / 2) / map.terrain.cellSize),
  maxX: Math.ceil((column * COLUMN + COLUMN / 2) / map.terrain.cellSize),
  minY: 0,
  maxY: map.terrain.heightCells - 1,
});

function addPlace(map: RouteMap, at: Footing, reset: Place["reset"] = null): number {
  const place = { x: at.x, y: at.y, part: at.part, alive: true, links: [], reset };
  map.places.push({ ...place, box: null, version: 0 });
  map.queue.push(map.places.length - 1);
  map.version += 1;
  return map.places.length - 1;
}

/** Reads a column again: places that are gone die, new ones join. */
export function scanColumn(map: RouteMap, column: number): void {
  const heights = standingHeights(map.still, column * COLUMN, map.tunables);
  const known = map.columns[column] ?? [];
  const kept = known.filter((index) => heights.includes(map.places[index]!.y));
  for (const index of known) {
    if (kept.includes(index)) continue;
    map.places[index]!.alive = false;
    map.version += 1;
  }
  const isKnown = (y: number): boolean => kept.some((index) => map.places[index]!.y === y);
  for (const y of heights) {
    if (!isKnown(y)) kept.push(addPlace(map, { x: column * COLUMN, y, part: -1 }));
  }
  map.columns[column] = kept;
  map.columnVersions[column] = boxShapeVersion(map.terrain, columnBox(map, column));
}

/** The places on a moving part, in its rest pose. */
function scanPart(map: RouteMap, body: MoverBody, part: number): number[] {
  if (!isRideable(body)) return [];
  const { field, origin } = body;
  const width = field.widthCells * field.cellSize;
  const found: number[] = [];
  for (let u = COLUMN / 2; u < width; u += COLUMN) {
    for (const y of standingHeights(field, u, map.tunables)) {
      found.push(addPlace(map, { x: origin.x + u, y: origin.y + y, part }));
    }
  }
  return found;
}

export function createMap({
  terrain,
  killZone,
  tunables,
  resets,
  timeSeconds,
}: MapSource): RouteMap {
  const map: RouteMap = {
    terrain,
    still: staticTerrain(terrain),
    killZone,
    tunables,
    resets,
    places: [],
    columns: [],
    onParts: [],
    onResets: new Map(),
    columnVersions: [],
    queue: [],
    search: null,
    cursor: { column: 0, place: 0 },
    workedAt: timeSeconds,
    version: 0,
  };
  map.onParts = terrain.movers.map((body, part) => scanPart(map, body, part));
  const columns = Math.floor((terrain.widthCells * terrain.cellSize) / COLUMN);
  for (let column = 0; column <= columns; column += 1) scanColumn(map, column);
  return map;
}

/** The place a blob standing at `footing` counts as being at, or null. */
export function placesAt(map: RouteMap, { x, y, part }: Footing): number[] {
  const column = Math.round(x / COLUMN);
  const near =
    part >= 0
      ? (map.onParts[part] ?? [])
      : [column, column - 1, column + 1].flatMap((c) => map.columns[c] ?? []);
  return near.filter((index) => {
    const place = map.places[index]!;
    return place.alive && Math.abs(place.x - x) <= COLUMN && Math.abs(place.y - y) <= SAME_LEVEL;
  });
}

const nearestOf = (map: RouteMap, indices: readonly number[], x: number): number | null =>
  indices.reduce<number | null>((best, index) => {
    const off = Math.abs(map.places[index]!.x - x);
    return best === null || off < Math.abs(map.places[best]!.x - x) ? index : best;
  }, null);

const resetKey = (id: number, vx: number): string =>
  `${id}:${Math.abs(vx) < 60 ? 0 : Math.sign(vx)}`;

/** The place of a reset touched on the way, by the side it was flown through; null when unknown. */
export const resetPlace = (map: RouteMap, reset: NonNullable<Forecast["reset"]>): number | null =>
  map.onResets.get(resetKey(reset.id, reset.state.vx)) ?? null;

/** Where a forecast ended, as a place; a reset seen for the first time joins the map. */
export function arrivalOf(map: RouteMap, end: Forecast): number | null {
  if (end.lethal) return null;
  if (end.reset) {
    const known = resetPlace(map, end.reset);
    if (known !== null) return known;
    const { id, state } = end.reset;
    const index = addPlace(map, { x: state.x, y: state.y, part: -1 }, { id, state });
    map.onResets.set(resetKey(id, state.vx), index);
    return index;
  }
  return end.footing && nearestOf(map, placesAt(map, end.footing), end.footing.x);
}

/** What is under the feet at `at` now: static ground, or the part it stands on. */
export function footingAt(terrain: TerrainGrid, at: Vec2): Footing {
  const under = terrain.movers.findIndex(
    (mover) => moverDistanceAt(mover, { x: at.x, y: at.y + 2 }) > -3
  );
  if (under < 0) return { x: at.x, y: at.y, part: -1 };
  const { pose, pivot } = terrain.movers[under]!;
  const rest = unposePoint(pose, pivot, at);
  return { x: rest.x, y: rest.y, part: under };
}

/** Every place on static ground, with how much ground lies about it: 0 (a lone post) … 1. */
export function groundPlaces(map: RouteMap): { x: number; y: number; breadth: number }[] {
  const onGround = map.places.filter(({ alive, part, reset }) => alive && part < 0 && !reset);
  return onGround.map(({ x, y }) => {
    const about = onGround.filter(
      (other) => Math.abs(other.x - x) <= COLUMN * 3 && Math.abs(other.y - y) <= SAME_LEVEL * 2
    );
    return { x, y, breadth: Math.min(1, (about.length - 1) / 6) };
  });
}
