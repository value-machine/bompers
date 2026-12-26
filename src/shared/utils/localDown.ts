import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import type { GravitySource, LocalDown } from "@/shared/types/localDown.types";

/** How fast a pull fades with distance (owner played this on the options page, planet-gravity D2). */
const PULL_FALLOFF = 1.3;
/** A blob's centre stands this far above the surface: the pull is still full there. */
const STANDING_HEIGHT = 14;

/** All sources pull together, each fading with distance; together never harder than the strongest. */
function sumOfPulls(sources: readonly GravitySource[], at: Vec2, gravity: number): LocalDown {
  let x = 0;
  let y = 0;
  let strongest = 0;
  for (const source of sources) {
    const dx = source.x - at.x;
    const dy = source.y - at.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 1e-6) continue;
    const surface = source.radius + STANDING_HEIGHT;
    const pull = source.pull * Math.pow(surface / Math.max(distance, surface), PULL_FALLOFF);
    x += (dx / distance) * pull;
    y += (dy / distance) * pull;
    strongest = Math.max(strongest, source.pull);
  }
  const length = Math.hypot(x, y);
  // Exactly balanced: nothing pulls, and down is where it is drawn anyway.
  if (length < 1e-6) return { x: 0, y: 1, strength: 0 };
  return { x: x / length, y: y / length, strength: gravity * Math.min(strongest, length) };
}

/**
 * The one answer to "which way is down here, and how strong" (planet-gravity). Every body asks it
 * for the place it is at and never assumes +y. Without gravity sources the match's gravity points
 * straight down everywhere; a level's sources replace that, and all pull together (owner, D2).
 */
export const downAt = (
  world: Pick<GameTunables["world"], "gravity" | "sources">,
  at: Vec2
): LocalDown =>
  world.sources && world.sources.length > 0
    ? sumOfPulls(world.sources, at, world.gravity)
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
