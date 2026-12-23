import { boxShapeVersion, type TerrainGrid } from "@/features/arena/api/arenaApi";
import { linkPlace } from "@/features/way-finding/services/routeLinks";
import {
  columnBox,
  createMap,
  scanColumn,
  type MapSource,
  type RouteMap,
} from "@/features/way-finding/services/routePlaces";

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

/** Forecasts per sim step, for all bots together; few while a bot is thinking about its move. */
const WORK_PER_STEP = 6;
const WORK_BESIDE_THINKING = 2;

/** Columns and places looked over for craters per sim step. */
const CHECKS_PER_STEP = 6;

const maps = new WeakMap<TerrainGrid, RouteMap>();

/** Goes on finding links, up to this step's share of forecasts. */
function findLinks(map: RouteMap, share: number): void {
  for (let work = 0; work < share; work += 1) {
    if (map.search?.next().done === false) continue;
    const next = map.queue.shift();
    map.search = next === undefined ? null : linkPlace(map, next);
    if (!map.search) return;
  }
}

/** Looks a few columns and places over: what a crater touched is read again. */
function lookOver(map: RouteMap): void {
  const { cursor, columns, places } = map;
  for (let i = 0; i < CHECKS_PER_STEP; i += 1) {
    cursor.column = (cursor.column + 1) % columns.length;
    const version = boxShapeVersion(map.terrain, columnBox(map, cursor.column));
    if (version !== map.columnVersions[cursor.column]) scanColumn(map, cursor.column);
    if (places.length === 0) return;
    cursor.place = (cursor.place + 1) % places.length;
    const place = places[cursor.place]!;
    if (!place.alive || !place.box || map.queue.includes(cursor.place)) continue;
    if (boxShapeVersion(map.terrain, place.box) !== place.version) map.queue.push(cursor.place);
  }
}

/** The round's route map, a step further built; the same one for every bot in the round. */
export function routeMapOf(source: MapSource): RouteMap {
  const known = maps.get(source.terrain);
  if (!known) {
    const created = createMap(source);
    maps.set(source.terrain, created);
    return created;
  }
  // Once per sim step, however many bots ask.
  if (source.timeSeconds === known.workedAt) return known;
  // `workedAt` is still the step before this one: a move takes a bot several steps to choose.
  const isThinking = known.thoughtAt === known.workedAt;
  known.workedAt = source.timeSeconds;
  lookOver(known);
  findLinks(known, isThinking ? WORK_BESIDE_THINKING : WORK_PER_STEP);
  return known;
}

/** A bot thinks about its move in this step: the map leaves it most of the next step's work. */
export function noteThinking(map: RouteMap): void {
  map.thoughtAt = map.workedAt;
}
