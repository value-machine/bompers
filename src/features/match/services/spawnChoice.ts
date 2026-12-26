import type { GameTunables } from "@/shared/types/gameTunables.types";
import { downAt } from "@/shared/utils/localDown";
import { hasGroundAlong } from "@/features/turned-terrain/api/turnedTerrainApi";
import type { Rect, Vec2 } from "@/shared/types/gameGeometry.types";
import { EMPTY_CELL, surfaceBelow, type TerrainGrid } from "@/features/arena/api/arenaApi";

/**
 * Respawn point choice (GDD § 6): of the level's predefined safe spawns, the one whose nearest
 * active opponent is farthest away. Ties go to the lowest index, so the choice is
 * deterministic. With no opponent in play, the player's own slot spawn is used.
 */
export interface ChooseSpawnArgs {
  spawns: readonly Vec2[];
  /** Feet points of the opponents currently in play. */
  opponents: readonly Vec2[];
  /** Used when there is no opponent to keep away from. */
  slot: number;
}

const nearestDistance = (point: Vec2, others: readonly Vec2[]): number =>
  Math.min(...others.map((other) => Math.hypot(other.x - point.x, other.y - point.y)));

/** Index into `spawns` of the chosen point (-1 only when there are no spawns). */
export function chooseSpawnIndex({ spawns, opponents, slot }: ChooseSpawnArgs): number {
  if (spawns.length === 0) return -1;
  if (opponents.length === 0) return slot % spawns.length;
  let best = 0;
  let bestDistance = -1;
  spawns.forEach((spawn, index) => {
    const distance = nearestDistance(spawn, opponents);
    if (distance > bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  return best;
}

/** The ground spawns are checked against: the terrain as it is now, down to the bounds' bottom. */
export interface SpawnGround {
  terrain: TerrainGrid;
  bounds: Rect;
  /** The match's gravity: around planets, below is toward them. Left out = straight down. */
  world?: GameTunables["world"];
}

/**
 * Something solid (terrain or a moving part where it is now) straight below the spawn's middle.
 * `hasGroundBelow` in `gameSim.ts` asks the same for a body in play, under its whole width.
 */
const isOverGround = ({ terrain, bounds }: SpawnGround, { x, y }: Vec2): boolean =>
  surfaceBelow(terrain, { x: x - 0.5, y, w: 1, range: bounds.y + bounds.h - y }) !== null;

/**
 * How far sideways from a spawn the nearest terrain below its height is; Infinity when none is.
 * One pass over the samples, moving parts left out: cheaper than casting down every column when
 * little or no ground is left.
 */
function sidewaysToTerrain({ terrain, bounds }: SpawnGround, spawn: Vec2): number {
  const { cells, cellSize, widthCells } = terrain;
  const firstRow = Math.max(0, Math.floor(spawn.y / cellSize));
  const endRow = Math.ceil((bounds.y + bounds.h) / cellSize);
  const end = Math.min(cells.length, endRow * widthCells);
  let nearest = Infinity;
  for (let index = firstRow * widthCells; index < end; index += 1) {
    if (cells[index] === EMPTY_CELL) continue;
    const x = ((index % widthCells) + 0.5) * cellSize;
    nearest = Math.min(nearest, Math.abs(x - spawn.x));
  }
  return nearest;
}

/**
 * The spawns that still have ground below (blasts and fire dig holes under them). When none has,
 * the ones with the shortest way sideways to remaining terrain, so the player can steer to it; all
 * of them when no ground is left (fair-credit-respawns D4, D5).
 */
export function spawnsOverGround(spawns: readonly Vec2[], ground: SpawnGround): readonly Vec2[] {
  const { terrain, bounds, world } = ground;
  if (world?.sources?.length) {
    const range = Math.hypot(bounds.w, bounds.h);
    const held = spawns.filter((from) =>
      hasGroundAlong(terrain, { from, down: downAt(world, from), range, world })
    );
    return held.length > 0 ? held : spawns;
  }
  const safe = spawns.filter((spawn) => isOverGround(ground, spawn));
  if (safe.length > 0) return safe;
  const ways = spawns.map((spawn) => sidewaysToTerrain(ground, spawn));
  const shortest = Math.min(...ways);
  return spawns.filter((_, index) => ways[index] === shortest);
}
