import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import type { GravitySource, LocalDown } from "@/shared/types/localDown.types";
import { downAt } from "@/shared/utils/localDown";

/**
 * What a bot knows of a level with planets: which way it would fall anywhere, whose ground it is
 * near, and where "so far along the ground" is on something round.
 */

type World = GameTunables["world"];

/** Straight down: how every body stands in a level without planets. */
export const UPRIGHT: Vec2 = { x: 0, y: 1 };

export const hasPlanets = ({ sources }: World): boolean => (sources?.length ?? 0) > 0;

/** Distance between two known pulls, world units: down turns little over this. */
const CELL = 16;

/** The table reaches this far past the planets; farther out the round's own answer is asked. */
const BEYOND = 500;

/** The pull at the corners of a coarse grid, each worked out when it is first asked for. */
interface PullTable {
  left: number;
  top: number;
  columns: number;
  rows: number;
  /** Per corner x, y (a unit vector) and strength; NaN = not asked yet. */
  pulls: Float64Array;
}

const tables = new WeakMap<World, PullTable>();

function tableOf(world: World): PullTable {
  const known = tables.get(world);
  if (known) return known;
  const sources = world.sources!;
  const left = Math.min(...sources.map(({ x, radius }) => x - radius)) - BEYOND;
  const top = Math.min(...sources.map(({ y, radius }) => y - radius)) - BEYOND;
  const right = Math.max(...sources.map(({ x, radius }) => x + radius)) + BEYOND;
  const bottom = Math.max(...sources.map(({ y, radius }) => y + radius)) + BEYOND;
  const columns = Math.ceil((right - left) / CELL) + 1;
  const rows = Math.ceil((bottom - top) / CELL) + 1;
  const pulls = new Float64Array(columns * rows * 3).fill(NaN);
  const table = { left, top, columns, rows, pulls };
  tables.set(world, table);
  return table;
}

/** Where a corner's three numbers start. */
function cornerAt(world: World, table: PullTable, corner: number): number {
  const index = corner * 3;
  if (Number.isNaN(table.pulls[index]!)) {
    const { left, top, columns } = table;
    const at = {
      x: left + (corner % columns) * CELL,
      y: top + Math.floor(corner / columns) * CELL,
    };
    const { x, y, strength } = downAt(world, at);
    table.pulls.set([x, y, strength], index);
  }
  return index;
}

/** The pull between four corners, `u` and `v` of the way from the first; null when they cancel. */
function between(
  pulls: Float64Array,
  [a, b, c, d]: readonly [number, number, number, number],
  { u, v }: { u: number; v: number }
): LocalDown | null {
  const mix = (k: 0 | 1 | 2): number =>
    (pulls[a + k]! * (1 - u) + pulls[b + k]! * u) * (1 - v) +
    (pulls[c + k]! * (1 - u) + pulls[d + k]! * u) * v;
  const x = mix(0);
  const y = mix(1);
  const length = Math.sqrt(x * x + y * y);
  return length < 0.1 ? null : { x: x / length, y: y / length, strength: mix(2) };
}

/**
 * `downAt` for a bot's guesses, read off a coarse table: planets do not move, and a forecast asks
 * this at every step. The round itself never uses it.
 */
export function pullAt(world: World, at: Vec2): LocalDown {
  const table = tableOf(world);
  const { columns, rows, pulls } = table;
  const u = (at.x - table.left) / CELL;
  const v = (at.y - table.top) / CELL;
  if (u < 0 || v < 0 || u >= columns - 1 || v >= rows - 1) return downAt(world, at);
  const [column, row] = [Math.floor(u), Math.floor(v)];
  const corner = row * columns + column;
  const corners = [
    cornerAt(world, table, corner),
    cornerAt(world, table, corner + 1),
    cornerAt(world, table, corner + columns),
    cornerAt(world, table, corner + columns + 1),
  ] as const;
  // Between corners that pull opposite ways there is nothing to go by.
  return between(pulls, corners, { u: u - column, v: v - row }) ?? downAt(world, at);
}

export const planetsOf = ({ sources }: World): readonly GravitySource[] =>
  (sources ?? []).filter(({ isDrain }) => !isDrain);

/** The planet whose ground is nearest, as an index into `planetsOf`. */
export function nearestPlanet(planets: readonly GravitySource[], at: Vec2): number {
  let best = { index: -1, gap: Infinity };
  planets.forEach(({ x, y, radius }, index) => {
    const gap = Math.hypot(at.x - x, at.y - y) - radius;
    if (gap < best.gap) best = { index, gap };
  });
  return best.index;
}

/** Distance from the edge of the nearest drain's hole; Infinity without one. */
export function distanceToDrain({ sources }: World, at: Vec2): number {
  let nearest = Infinity;
  for (const { x, y, radius, isDrain } of sources ?? []) {
    if (isDrain) nearest = Math.min(nearest, Math.hypot(at.x - x, at.y - y) - radius);
  }
  return nearest;
}

/** Two blobs see each other over the ground between them from this high, world units. */
const EYE_HEIGHT = 40;

/**
 * The place `distance` along the ground from `at` (+ is a standing body's right), as high above it:
 * round the planet it is on, and no farther than the two can still see each other.
 */
export function alongGround(world: World, at: Vec2, distance: number): Vec2 {
  const planets = planetsOf(world);
  const planet = planets[nearestPlanet(planets, at)];
  if (!planet) return { x: at.x + distance, y: at.y };
  const { x, y, radius } = planet;
  const inSight = 2 * Math.acos(radius / (radius + EYE_HEIGHT));
  const angle = Math.max(-inSight, Math.min(inSight, distance / radius));
  const [dx, dy, cos, sin] = [at.x - x, at.y - y, Math.cos(angle), Math.sin(angle)];
  return { x: x + dx * cos - dy * sin, y: y + dx * sin + dy * cos };
}
