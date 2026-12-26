import type { Vec2 } from "@/shared/types/gameGeometry.types";

/** Which way is down at a place (a unit vector) and how hard it pulls there, units / s². */
export interface LocalDown extends Vec2 {
  strength: number;
}
