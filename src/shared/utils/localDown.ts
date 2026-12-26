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

function feel(source: GravitySource, at: Vec2, falloff: number): Felt {
  const dx = source.x - at.x;
  const dy = source.y - at.y;
  // Exactly on its centre any way is as good.
  const distance = Math.hypot(dx, dy) || 1;
  const surface = source.radius + STANDING_HEIGHT;
  const pull = source.pull * Math.pow(surface / Math.max(distance, surface), falloff);
  return {
    x: dx / distance,
    y: dy / distance,
    gap: distance - source.radius,
    pull,
    full: source.pull,
  };
}

/**
 * All sources pull together, each fading with distance; together never harder than the strongest.
 * Two exceptions. Close to its ground a planet holds a body alone (`holdHeight`), so down is
 * straight into the ground and a neighbour never tilts who stands, walks or climbs out of a crater
 * there. And where the pulls cancel, a small pull is left (`minPull`), so no body hangs in the air.
 */
function sumOfPulls(sources: readonly GravitySource[], at: Vec2, world: World): LocalDown {
  const { pullFalloff, minPull, holdHeight } = world.planets;
  const felt = sources.map((source) => feel(source, at, pullFalloff));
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
  const strength = world.gravity * Math.max(minPull, Math.min(strongest, length));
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
