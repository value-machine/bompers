import type { Vec2 } from "@/shared/types/gameGeometry.types";

/** Which way is down at a place (a unit vector) and how hard it pulls there, units / s². */
export interface LocalDown extends Vec2 {
  strength: number;
}

/** A point that pulls bodies toward it: a planet's centre (LEVEL_FORMAT § 6, role `gravity`). */
export interface GravitySource extends Vec2 {
  /** The planet's radius: the pull is full at its surface and fades from there out. */
  radius: number;
  /** Pull at the surface, × the match's gravity. */
  pull: number;
}
