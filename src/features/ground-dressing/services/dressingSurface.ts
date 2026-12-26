import type { Rect, Vec2 } from "@/shared/types/gameGeometry.types";

/**
 * The ground a dressing lies along, told as "so far along, so deep under the surface", so one
 * pattern fits the rim of a planet and the top of a platform alike.
 */
export interface DressingSurface {
  /** Length along the ground, world units. */
  length: number;
  /** It goes all the way round: its end meets its start. */
  isClosed: boolean;
  /** How deep there is ground to dress. */
  depth: number;
  /** World point `along` the ground and `deep` under it (negative = above it). */
  at: (along: number, deep: number) => Vec2;
}

/** Part of a planet's rim, degrees clockwise from its top. */
export interface RimArc {
  from: number;
  to: number;
}

const FULL_TURN = 360;

/** The rim of a circle, or the part of it in `arc`. */
export function rimSurface(
  circle: { x: number; y: number; r: number },
  arc: RimArc | null
): DressingSurface {
  const from = arc ? arc.from : 0;
  const span = arc ? Math.min(FULL_TURN, Math.max(0, arc.to - arc.from)) : FULL_TURN;
  const radians = (degrees: number): number => (degrees * Math.PI) / 180;
  return {
    length: radians(span) * circle.r,
    isClosed: span >= FULL_TURN,
    depth: circle.r,
    at: (along, deep) => {
      const angle = radians(from - 90) + along / circle.r;
      const out = circle.r - deep;
      return { x: circle.x + Math.cos(angle) * out, y: circle.y + Math.sin(angle) * out };
    },
  };
}

/** The top edge of a box. */
export const topSurface = ({ x, y, w, h }: Rect): DressingSurface => ({
  length: w,
  isClosed: false,
  depth: h,
  at: (along, deep) => ({ x: x + along, y: y + deep }),
});
