import type { Rect } from "@/shared/types/gameGeometry.types";
import { hurtBox, type PlayerState } from "@/features/player/api/playerApi";

/**
 * The touch pickup every sky drop shares (point orbs, weapon crates; the fixed pickups and the
 * falling bombs use it too). Falling and the drop timer are `@/shared/utils/dropMotion`.
 */
const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The first of `players` whose hurt box (lower while crouched, crouch-sink D6) touches `box` (they take the drop), or undefined. */
export const firstToucher = (box: Rect, players: readonly PlayerState[]): PlayerState | undefined =>
  players.find((player) => overlaps(box, hurtBox(player)));
