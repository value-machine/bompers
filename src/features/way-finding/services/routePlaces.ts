import type { Rect, Vec2 } from "@/shared/types/gameGeometry.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import { unposePoint } from "@/shared/utils/levelMotion";
import { fromBody, isUpright, toBody } from "@/shared/utils/localDown";
import {
  boxShapeVersion,
  isSolidAt,
  moverDistanceAt,
  type MoverBody,
  type SampleBox,
  type TerrainGrid,
} from "@/features/arena/api/arenaApi";
import {
  UPRIGHT,
  hasPlanets,
  nearestPlanet,
  planetsOf,
} from "@/features/way-finding/services/planetGround";
import type {
  Footing,
  Forecast,
  ForecastStart,
  ResetPoint,
} from "@/features/way-finding/types/wayFinding.types";

/**
 * The places on the route map: where a blob can stand, read off the terrain line by line. In a
 * plain level the lines are columns; around planets they run in to each planet's middle, so its
 * whole ground is read, underside included.
 */

/** Distance between two lines of places along the ground, world units (about a blob's width). */
export const COLUMN = 32;

/** A landing this far above or below a place counts as that place (slopes, small steps). */
export const SAME_LEVEL = 20;

/** Ground this far above a planet's own circle is still read as that planet's. */
const ABOVE_PLANET = 200;

export interface Link {
  to: number;
  /** Seconds, the wait for a moving part included. */
  cost: number;
}

/** A place to stand (on a moving part: in its rest pose), or a reset to headbutt on from. */
export interface Place extends Footing {
  /** Which way the feet of a blob that stands there point. */
  down: Vec2;
  /** The line it was read off; −1 for a reset or on a moving part. */
  line: number;
  alive: boolean;
  links: Link[];
  /** For a reset: the blob's state when it can headbutt again. */
  reset: { id: number; state: ForecastStart } | null;
  /** The samples its links flew through, and their version then. */
  box: SampleBox | null;
  version: number;
}

/** A line along which the ground is looked for, from the open air down. */
interface Line {
  top: Vec2;
  down: Vec2;
  length: number;
  /** The lines to its left and right as a body there sees it; −1 where there is none. */
  beside: readonly [number, number];
  /** The planet it leads into; −1 in a plain level. */
  planet: number;
}

export interface RouteMap {
  terrain: TerrainGrid;
  still: TerrainGrid;
  killZone: Rect;
  tunables: GameTunables;
  resets: readonly ResetPoint[];
  places: Place[];
  lines: readonly Line[];
  /** Places on static ground per line, and per moving part. */
  onLines: number[][];
  onParts: number[][];
  onResets: Map<string, number>;
  lineVersions: number[];
  /** Places whose links are still to be found. */
  queue: number[];
  /** The search for one place's links that is under way: it yields after every forecast. */
  search: Generator<void> | null;
  /** Where the look-over for craters is. */
  cursor: { line: number; place: number };
  workedAt: number;
  /** Sim time of the last step in which a bot thought about its move. */
  thoughtAt: number;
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

const pointOn = ({ top, down }: Pick<Line, "top" | "down">, depth: number, aside = 0): Vec2 => {
  const by = fromBody(down, { x: aside, y: depth });
  return { x: top.x + by.x, y: top.y + by.y };
};

/** The lines of a plain level: a column every `COLUMN` units. */
function columnLines({ widthCells, heightCells, cellSize }: TerrainGrid): Line[] {
  const last = Math.floor((widthCells * cellSize) / COLUMN);
  return Array.from({ length: last + 1 }, (_, column) => ({
    top: { x: column * COLUMN, y: 0 },
    down: UPRIGHT,
    length: heightCells * cellSize,
    beside: [column - 1, column < last ? column + 1 : -1],
    planet: -1,
  }));
}

/** The lines around each planet, clockwise: that is to the right of a body that stands there. */
function planetLines({ world }: GameTunables): Line[] {
  const lines: Line[] = [];
  planetsOf(world).forEach(({ x, y, radius }, planet) => {
    const first = lines.length;
    const count = Math.max(3, Math.round((2 * Math.PI * radius) / COLUMN));
    const length = radius + ABOVE_PLANET;
    for (let i = 0; i < count; i += 1) {
      const turn = (2 * Math.PI * i) / count;
      const down = { x: -Math.cos(turn), y: -Math.sin(turn) };
      lines.push({
        top: { x: x - down.x * length, y: y - down.y * length },
        down,
        length,
        beside: [first + ((i + count - 1) % count), first + ((i + 1) % count)],
        planet,
      });
    }
  });
  return lines;
}

const isSolidOn = (grid: TerrainGrid, line: Line, { depth, aside = 0 }: OnLine): boolean => {
  const { x, y } = pointOn(line, depth, aside);
  return isSolidAt(grid, x, y);
};

interface OnLine {
  depth: number;
  aside?: number;
}

/** The ground's own height: a sample's top edge, or on a slanting line a closer look. */
function surfaceAt(grid: TerrainGrid, line: Line, depth: number): number {
  if (isUpright(line.down)) return depth - grid.cellSize / 2;
  let surface = depth;
  while (surface > depth - grid.cellSize && isSolidOn(grid, line, { depth: surface - 1 })) {
    surface -= 1;
  }
  return surface;
}

/** Places on `line` where a blob can stand in `grid`: open air above ground. */
function standingPoints(grid: TerrainGrid, line: Line, { player, world }: GameTunables): Vec2[] {
  const points: Vec2[] = [];
  const half = player.width / 2 - 2;
  const planets = planetsOf(world);
  const isFree = (depth: number): boolean =>
    [0.5, 0.95].every((up) =>
      [-half, 0, half].every(
        (aside) => !isSolidOn(grid, line, { depth: depth - player.height * up, aside })
      )
    );
  const isOwn = (at: Vec2): boolean =>
    line.planet < 0 || nearestPlanet(planets, at) === line.planet;
  let above = false;
  for (let depth = grid.cellSize / 2; depth < line.length; depth += grid.cellSize) {
    const solid = isSolidOn(grid, line, { depth });
    const surface = solid && !above ? surfaceAt(grid, line, depth) : null;
    above = solid;
    if (surface === null || !isFree(surface)) continue;
    const at = pointOn(line, surface);
    if (isOwn(at)) points.push(at);
  }
  return points;
}

/** The samples a line's places depend on. */
export function lineBox({ lines, terrain }: RouteMap, line: number): SampleBox {
  const { top, down, length } = lines[line]!;
  const end = { x: top.x + down.x * length, y: top.y + down.y * length };
  const pad = COLUMN / 2;
  const { cellSize, heightCells } = terrain;
  return {
    minX: Math.floor((Math.min(top.x, end.x) - pad) / cellSize),
    maxX: Math.ceil((Math.max(top.x, end.x) + pad) / cellSize),
    minY: Math.max(0, Math.floor((Math.min(top.y, end.y) - pad) / cellSize)),
    maxY: Math.min(heightCells - 1, Math.ceil((Math.max(top.y, end.y) + pad) / cellSize)),
  };
}

function addPlace(
  map: RouteMap,
  at: Footing & { down?: Vec2; line?: number },
  reset: Place["reset"] = null
): number {
  const { x, y, part, down = UPRIGHT, line = -1 } = at;
  map.places.push({
    ...{ x, y, part, down, line, reset },
    ...{ alive: true, links: [], box: null, version: 0 },
  });
  map.queue.push(map.places.length - 1);
  map.version += 1;
  return map.places.length - 1;
}

/** Reads a line again: places that are gone die, new ones join. */
export function scanLine(map: RouteMap, line: number): void {
  const { down } = map.lines[line]!;
  const points = standingPoints(map.still, map.lines[line]!, map.tunables);
  const isAt = (index: number, { x, y }: Vec2): boolean =>
    map.places[index]!.x === x && map.places[index]!.y === y;
  const known = map.onLines[line] ?? [];
  const kept = known.filter((index) => points.some((point) => isAt(index, point)));
  for (const index of known) {
    if (kept.includes(index)) continue;
    map.places[index]!.alive = false;
    map.version += 1;
  }
  for (const point of points) {
    if (kept.some((index) => isAt(index, point))) continue;
    kept.push(addPlace(map, { ...point, part: -1, down, line }));
  }
  map.onLines[line] = kept;
  map.lineVersions[line] = boxShapeVersion(map.terrain, lineBox(map, line));
}

/** The places on a moving part, in its rest pose. */
function scanPart(map: RouteMap, body: MoverBody, part: number): number[] {
  // Around planets a moving part is something to look out for, not a place to ride.
  if (!isRideable(body) || hasPlanets(map.tunables.world)) return [];
  const { field, origin } = body;
  const width = field.widthCells * field.cellSize;
  const length = field.heightCells * field.cellSize;
  const found: number[] = [];
  for (let u = COLUMN / 2; u < width; u += COLUMN) {
    const line: Line = {
      ...{ top: { x: u, y: 0 }, down: UPRIGHT, length },
      ...{ beside: [-1, -1], planet: -1 },
    };
    for (const { y } of standingPoints(field, line, map.tunables)) {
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
    lines: hasPlanets(tunables.world) ? planetLines(tunables) : columnLines(terrain),
    onLines: [],
    onParts: [],
    onResets: new Map(),
    lineVersions: [],
    queue: [],
    search: null,
    cursor: { line: 0, place: 0 },
    workedAt: timeSeconds,
    thoughtAt: -1,
    version: 0,
  };
  map.onParts = terrain.movers.map((body, part) => scanPart(map, body, part));
  map.lines.forEach((_, line) => scanLine(map, line));
  return map;
}

/** The lines a blob at `at` may be standing on, the nearest first. */
function linesNear({ lines, tunables }: RouteMap, at: Vec2): number[] {
  const planets = planetsOf(tunables.world);
  const column = Math.round(at.x / COLUMN);
  if (!hasPlanets(tunables.world)) return [column, column - 1, column + 1];
  const planet = nearestPlanet(planets, at);
  const first = lines.findIndex((line) => line.planet === planet);
  if (first < 0) return [];
  const count = lines.filter((line) => line.planet === planet).length;
  const turn = Math.atan2(at.y - planets[planet]!.y, at.x - planets[planet]!.x) / (2 * Math.PI);
  const nearest = first + (((Math.round(turn * count) % count) + count) % count);
  return [nearest, ...lines[nearest]!.beside];
}

/** From a place to a point, as a blob standing there sees it: + right and + down. */
export const seenAt = (place: Place, { x, y }: Vec2): Vec2 =>
  toBody(place.down, { x: x - place.x, y: y - place.y });

/** The place a blob standing at `footing` counts as being at, or null. */
export function placesAt(map: RouteMap, footing: Footing): number[] {
  const { part } = footing;
  const near =
    part >= 0
      ? (map.onParts[part] ?? [])
      : linesNear(map, footing).flatMap((line) => map.onLines[line] ?? []);
  return near.filter((index) => {
    const place = map.places[index]!;
    const by = seenAt(place, footing);
    return place.alive && Math.abs(by.x) <= COLUMN && Math.abs(by.y) <= SAME_LEVEL;
  });
}

/** The place next to `place` on that side, up or down at most `step`; null when there is none. */
export function placeBeside(
  map: RouteMap,
  place: Place,
  { side, step }: { side: number; step: number }
): number | null {
  const line = place.line < 0 ? -1 : map.lines[place.line]!.beside[side < 0 ? 0 : 1];
  const near = place.part >= 0 ? map.onParts[place.part] : map.onLines[line];
  const found = (near ?? []).filter((index) => {
    const other = map.places[index]!;
    const isNext = place.part < 0 || other.x === place.x + side * COLUMN;
    return other.alive && isNext && Math.abs(seenAt(place, other).y) <= step;
  });
  return found.length > 0 ? Math.min(...found) : null;
}

const nearestOf = (map: RouteMap, indices: readonly number[], at: Vec2): number | null => {
  const offOf = (index: number): number => Math.abs(seenAt(map.places[index]!, at).x);
  return indices.reduce<number | null>(
    (best, index) => (best === null || offOf(index) < offOf(best) ? index : best),
    null
  );
};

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
    const index = addPlace(
      map,
      { x: state.x, y: state.y, down: state.down, part: -1 },
      { id, state }
    );
    map.onResets.set(resetKey(id, state.vx), index);
    return index;
  }
  return end.footing && nearestOf(map, placesAt(map, end.footing), end.footing);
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
