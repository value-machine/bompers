import type { Rect, Vec2 } from "@/shared/types/gameGeometry.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import { fromBody, isInDrain, isUpright, toBody } from "@/shared/utils/localDown";
import {
  EDGE_EPSILON,
  circleHitsSolid,
  fieldDistanceAt,
  fieldNormalAt,
  groundFrictionAt,
  groundFrictionBelow,
  isSolidAt,
  rectHitsSolid,
  settleCircle,
  settleOn,
  surfaceBelow,
  type CircleSettle,
  type FieldCircle,
  type TerrainGrid,
} from "@/features/arena/api/arenaApi";

/**
 * Terrain as a body with its own down sees it (planet-gravity): turned about `pivot` so that the
 * body's down is +y. A body then asks the same questions in the same words on a planet's underside
 * as on flat ground. The samples are not copied: each question is asked at the turned-back place,
 * the way a moving part's own field is read.
 */
export interface TurnedTerrain {
  grid: TerrainGrid;
  cellSize: number;
  /** World point that stays where it is. */
  pivot: Vec2;
  /** The body's down in the world, a unit vector. */
  down: Vec2;
}

/** What a body stands in: the terrain as it is, or turned to the body's own down. */
export type Ground = TerrainGrid | TurnedTerrain;

export const turnTerrain = (
  grid: TerrainGrid,
  turn: Pick<TurnedTerrain, "pivot" | "down">
): TurnedTerrain => ({ grid, cellSize: grid.cellSize, ...turn });

/** Asked on every query, so it reads a field a plain grid has too, instead of looking for a missing one. */
const isTurned = (ground: Ground): ground is TurnedTerrain => !("cells" in ground);

/** A point in the turned view → the world. */
function worldPoint({ pivot, down }: TurnedTerrain, p: Vec2): Vec2 {
  const v = fromBody(down, { x: p.x - pivot.x, y: p.y - pivot.y });
  return { x: pivot.x + v.x, y: pivot.y + v.y };
}

export const circleHits = (ground: Ground, circle: FieldCircle): boolean =>
  isTurned(ground)
    ? circleHitsSolid(ground.grid, { ...circle, center: worldPoint(ground, circle.center) })
    : circleHitsSolid(ground, circle);

/** Outward normal of the ground at a point. */
export const normalAt = (ground: Ground, p: Vec2): Vec2 =>
  isTurned(ground)
    ? toBody(ground.down, fieldNormalAt(ground.grid, worldPoint(ground, p)))
    : fieldNormalAt(ground, p);

/** `settleCircle` along the body's down. */
export function settle(
  ground: Ground,
  circle: FieldCircle,
  reach: { rise: number; drop: number }
): CircleSettle {
  if (!isTurned(ground)) return settleCircle(ground, circle, reach);
  const { x, y } = circle.center;
  const hits = (by: number): boolean => circleHits(ground, { ...circle, center: { x, y: y + by } });
  return settleOn(hits, y, reach);
}

/**
 * How far around a point there is surely no ground: the field's own distance, less a sample for
 * what lies between its samples. One reading that clears a whole box or a stretch of a scan, so a
 * body in the open air costs next to nothing (planet-gravity D23).
 */
const clearAround = (ground: TurnedTerrain, p: Vec2): number =>
  -fieldDistanceAt(ground.grid, worldPoint(ground, p)) - ground.cellSize;

/**
 * Any solid in the rect; a turned one is read at points half a sample apart, like a moving part.
 * Second copy (code-style F2) of the loop in `rectHitsMovers`, `arena/services/terrainGrid.ts`.
 */
export function rectHits(ground: Ground, rect: Rect): boolean {
  if (!isTurned(ground)) return rectHitsSolid(ground, rect);
  const step = ground.cellSize / 2;
  const nx = Math.max(1, Math.ceil(rect.w / step));
  const ny = Math.max(1, Math.ceil(rect.h / step));
  const inset = EDGE_EPSILON;
  const middle = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
  if (clearAround(ground, middle) >= Math.hypot(rect.w, rect.h) / 2) return false;
  for (let j = 0; j <= ny; j += 1) {
    const y = rect.y + inset + ((rect.h - inset * 2) * j) / ny;
    for (let i = 0; i <= nx; i += 1) {
      const x = rect.x + inset + ((rect.w - inset * 2) * i) / nx;
      if (fieldDistanceAt(ground.grid, worldPoint(ground, { x, y })) > 0) return true;
    }
  }
  return false;
}

/** A level span of the body's width at its feet. */
interface Span {
  x: number;
  y: number;
  w: number;
}

/** Grip of the ground just under a span: the average over its solid samples, 1 when there are none. */
export function gripBelow(ground: Ground, span: Span): number {
  if (!isTurned(ground)) return groundFrictionBelow(ground, span);
  const { cellSize } = ground;
  let sum = 0;
  let count = 0;
  for (let x = span.x + cellSize / 2; x < span.x + span.w; x += cellSize) {
    const grip = groundFrictionAt(ground.grid, worldPoint(ground, { x, y: span.y + cellSize / 2 }));
    if (grip === null) continue;
    sum += grip;
    count += 1;
  }
  return count > 0 ? sum / count : 1;
}

/** Top of the first ground under a span within `range`, or null. */
export function topBelow(ground: Ground, span: Span & { range: number }): number | null {
  if (!isTurned(ground)) return surfaceBelow(ground, span);
  const { cellSize } = ground;
  const half = span.w / 2;
  for (let row = 0; row * cellSize <= span.range; ) {
    const top = span.y + row * cellSize;
    // The strips that lie wholly inside the clear circle around this one's middle are free.
    const clear = clearAround(ground, { x: span.x + half, y: top });
    const free = clear > half ? Math.sqrt(clear * clear - half * half) - 1 : 0;
    const skip = Math.floor(free / cellSize);
    if (skip === 0 && rectHits(ground, { x: span.x, y: top, w: span.w, h: 1 })) return top;
    row += Math.max(1, skip);
  }
  return null;
}

/**
 * How far below a point the ground is, along the point's own down; null when there is none within
 * `range` (contact shadows, a bomb's landing ring).
 */
export function gapBelow(
  grid: TerrainGrid,
  from: { at: Vec2; down: Vec2; width: number; range: number }
): number | null {
  const { at, down, width, range } = from;
  const ground = isUpright(down) ? grid : turnTerrain(grid, { pivot: at, down });
  const top = topBelow(ground, { x: at.x - width / 2, y: at.y, w: width, range });
  return top === null ? null : top - at.y;
}

/** Something solid straight along `down` from a point, within `range`, before any drain (spawns on planets). */
export function hasGroundAlong(
  grid: TerrainGrid,
  ray: { from: Vec2; down: Vec2; range: number; world: GameTunables["world"] }
): boolean {
  const { from, down, range, world } = ray;
  for (let by = 0; by <= range; by += grid.cellSize) {
    const at = { x: from.x + down.x * by, y: from.y + down.y * by };
    if (isInDrain(world, at)) return false;
    if (isSolidAt(grid, at.x, at.y)) return true;
  }
  return false;
}
