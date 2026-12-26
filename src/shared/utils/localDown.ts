import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import type { GravitySource, LocalDown } from "@/shared/types/localDown.types";

type World = GameTunables["world"];

/** A blob's centre stands this far above the surface: the pull is still full there. */
const STANDING_HEIGHT = 14;

/** One source as felt at a place: the way to it and its own pull there. */
interface Felt {
  /** Unit vector toward its centre. */
  x: number;
  y: number;
  /** Above its surface, world units (negative in a crater). */
  gap: number;
  pull: number;
  /** Its pull at the surface. */
  full: number;
}

function feel(source: GravitySource, at: Vec2, planets: World["planets"]): Felt {
  const dx = source.x - at.x;
  const dy = source.y - at.y;
  // Exactly on its centre any way is as good.
  const distance = Math.hypot(dx, dy) || 1;
  const surface = source.isDrain
    ? source.radius * planets.drainReach
    : source.radius + STANDING_HEIGHT;
  const fade = Math.pow(surface / Math.max(distance, surface), planets.pullFalloff);
  const pull = source.pull * fade;
  return {
    x: dx / distance,
    y: dy / distance,
    gap: distance - source.radius,
    pull,
    full: source.pull,
  };
}

/** The pull left where the sources' own is weaker: a little between planets, full far out in space. */
function leastPull(gap: number, { minPull, far }: World["planets"]): number {
  const out = Math.min(1, Math.max(0, (gap - far.height) / far.ramp));
  return minPull + (1 - minPull) * out;
}

/**
 * All sources pull together, each fading with distance; together never harder than the strongest.
 * Two exceptions. Close to its ground a planet holds a body alone (`holdHeight`), so down is
 * straight into the ground and a neighbour never tilts who stands, walks or climbs out of a crater
 * there. And where the pulls cancel, a small pull is left (`minPull`), so no body hangs in the air;
 * far out in space it grows to full, so nobody stays away (`far`).
 */
function sumOfPulls(sources: readonly GravitySource[], at: Vec2, world: World): LocalDown {
  const { holdHeight } = world.planets;
  const felt = sources.map((source) => feel(source, at, world.planets));
  const nearest = felt.reduce((best, one) => (one.gap < best.gap ? one : best));
  // 0 standing on the nearest planet … 1 from `holdHeight` up.
  const share = Math.min(1, Math.max(0, (nearest.gap - STANDING_HEIGHT) / holdHeight));
  let x = 0;
  let y = 0;
  let strongest = 0;
  for (const one of felt) {
    const pull = one === nearest ? one.pull : one.pull * share;
    x += one.x * pull;
    y += one.y * pull;
    strongest = Math.max(strongest, one.full);
  }
  const length = Math.hypot(x, y);
  const least = leastPull(nearest.gap, world.planets);
  const strength = world.gravity * Math.max(least, Math.min(strongest, length));
  if (length < 1e-6) return { x: nearest.x, y: nearest.y, strength };
  return { x: x / length, y: y / length, strength };
}

/**
 * The one answer to "which way is down here, and how strong" (planet-gravity). Every body asks it
 * for the place it is at and never assumes +y. Without gravity sources the match's gravity points
 * straight down everywhere; a level's sources replace that, and all pull together (owner, D2).
 */
export const downAt = (world: World, at: Vec2): LocalDown =>
  world.sources && world.sources.length > 0
    ? sumOfPulls(world.sources, at, world)
    : { x: 0, y: 1, strength: world.gravity };

/** Has this place gone down a drain? Whoever and whatever is there leaves the arena. */
export const isInDrain = (world: World, at: Vec2): boolean =>
  world.sources?.some(
    ({ x, y, radius, isDrain }) => isDrain === true && Math.hypot(at.x - x, at.y - y) < radius
  ) ?? false;

/** The sources that are planets, drains left out. */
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

/** Steps of the walk down the pull, and how far it is followed, world units. */
const FALL_STRIDE = 8;
const FALL_REACH = 4000;

/** Does something let go here end up down a drain, instead of on a planet? */
export function fallsInDrain(world: World, at: Vec2): boolean {
  if (!world.sources?.some(({ isDrain }) => isDrain)) return false;
  const planets = planetsOf(world);
  let { x, y } = at;
  for (let gone = 0; gone < FALL_REACH; gone += FALL_STRIDE) {
    if (isInDrain(world, { x, y })) return true;
    if (planets.some((p) => Math.hypot(x - p.x, y - p.y) < p.radius + STANDING_HEIGHT))
      return false;
    const down = downAt(world, { x, y });
    x += down.x * FALL_STRIDE;
    y += down.y * FALL_STRIDE;
  }
  return false;
}

/** Down is straight down: a body stands as the axes do. */
export const isUpright = (down: Vec2): boolean => down.x === 0 && down.y === 1;

/** A world direction as the body standing on `down` sees it: +y toward its feet, +x its right. */
export const toBody = (down: Vec2, v: Vec2): Vec2 => ({
  x: v.x * down.y - v.y * down.x,
  y: v.x * down.x + v.y * down.y,
});

/** The way back from `toBody`. */
export const fromBody = (down: Vec2, v: Vec2): Vec2 => ({
  x: v.x * down.y + v.y * down.x,
  y: v.y * down.y - v.x * down.x,
});

/** How far a body standing on `down` is turned from upright, radians clockwise. */
export const bodyTurn = (down: Vec2): number => (isUpright(down) ? 0 : Math.atan2(-down.x, down.y));
