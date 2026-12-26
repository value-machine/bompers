import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import type { LocalDown } from "@/shared/types/localDown.types";

/**
 * The one answer to "which way is down here, and how strong" (planet-gravity). Every body asks it
 * for the place it is at and never assumes +y. The match's gravity points straight down
 * everywhere; levels with their own gravity sources will answer by place, here and nowhere else.
 */
export const downAt: (world: Pick<GameTunables["world"], "gravity">, at: Vec2) => LocalDown = (
  world
) => ({
  x: 0,
  y: 1,
  strength: world.gravity,
});
