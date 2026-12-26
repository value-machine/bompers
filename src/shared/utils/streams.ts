import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import type { Stream, StreamPull } from "@/shared/types/stream.types";

type World = GameTunables["world"];

/** Share of the half width over which the hold comes in from the edge. */
const EDGE_SHARE = 0.35;
/** Squares of the lookup, world units. */
const CELL = 64;

/** One straight bit of a stream's middle. */
interface Reach {
  from: Vec2;
  dir: Vec2;
  length: number;
}

const cellKey = (column: number, row: number): number => column * 100003 + row;

/** The reaches near each square, so a question costs a handful of them however long the stream is. */
const lookups = new WeakMap<Stream, ReadonlyMap<number, readonly Reach[]>>();

function buildLookup({ points, closed, width }: Stream): ReadonlyMap<number, readonly Reach[]> {
  const cells = new Map<number, Reach[]>();
  const ends = closed ? [...points, points[0]!] : points;
  const margin = width / 2;
  for (let i = 1; i < ends.length; i += 1) {
    const [from, to] = [ends[i - 1]!, ends[i]!];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (length < 1e-6) continue;
    const dir = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
    const first = {
      x: Math.floor((Math.min(from.x, to.x) - margin) / CELL),
      y: Math.floor((Math.min(from.y, to.y) - margin) / CELL),
    };
    const last = {
      x: Math.floor((Math.max(from.x, to.x) + margin) / CELL),
      y: Math.floor((Math.max(from.y, to.y) + margin) / CELL),
    };
    for (let column = first.x; column <= last.x; column += 1) {
      for (let row = first.y; row <= last.y; row += 1) {
        const key = cellKey(column, row);
        const reaches = cells.get(key);
        if (reaches) reaches.push({ from, dir, length });
        else cells.set(key, [{ from, dir, length }]);
      }
    }
  }
  return cells;
}

function lookupOf(stream: Stream): ReadonlyMap<number, readonly Reach[]> {
  const known = lookups.get(stream);
  if (known) return known;
  const built = buildLookup(stream);
  lookups.set(stream, built);
  return built;
}

/** The hold of one stream at a place, or null outside it. */
function pullOf(stream: Stream, at: Vec2): StreamPull | null {
  const key = cellKey(Math.floor(at.x / CELL), Math.floor(at.y / CELL));
  const reaches = lookupOf(stream).get(key);
  if (!reaches) return null;
  const half = stream.width / 2;
  let nearest = half;
  let best: StreamPull | null = null;
  for (const { from, dir, length } of reaches) {
    const along = (at.x - from.x) * dir.x + (at.y - from.y) * dir.y;
    const on = Math.min(length, Math.max(0, along));
    const toMiddle = { x: from.x + dir.x * on - at.x, y: from.y + dir.y * on - at.y };
    const away = Math.hypot(toMiddle.x, toMiddle.y);
    if (away >= nearest) continue;
    nearest = away;
    best = { stream, dir, toMiddle, grip: Math.min(1, (half - away) / (half * EDGE_SHARE)) };
  }
  return best && isPastEnd(stream, at) ? null : best;
}

/** Before the first or after the last point of an open stream: it ends there, square. */
function isPastEnd({ points, closed }: Stream, at: Vec2): boolean {
  if (closed) return false;
  const beyond = (end: Vec2, inward: Vec2): boolean =>
    Math.hypot(at.x - end.x, at.y - end.y) < CELL * 4 &&
    (at.x - end.x) * (inward.x - end.x) + (at.y - end.y) * (inward.y - end.y) < 0;
  const count = points.length;
  return beyond(points[0]!, points[1]!) || beyond(points[count - 1]!, points[count - 2]!);
}

/** The stream that holds a body at this place (the firmest, where two cross), or null. */
export function streamAt(world: World, at: Vec2): StreamPull | null {
  if (!world.streams?.length) return null;
  let best: StreamPull | null = null;
  for (const stream of world.streams) {
    const pull = pullOf(stream, at);
    if (pull && (!best || pull.grip > best.grip)) best = pull;
  }
  return best;
}

/**
 * Where a stream takes a body: along the flow, and back toward its middle, so it stays in round a
 * bend. `share` = 1 for a blob; loose things drift slower, so a rider catches up with them.
 */
export function flowOf({ stream, dir, toMiddle }: StreamPull, world: World, share = 1): Vec2 {
  const { speed, centring } = world.stream;
  const along = speed * stream.speed * share;
  return { x: dir.x * along + toMiddle.x * centring, y: dir.y * along + toMiddle.y * centring };
}

/** Share of the difference with the flow a body gives up in one step. */
export const grabShare = (grip: number, world: World, dt: number): number =>
  Math.min(1, world.stream.grab * grip * dt);
