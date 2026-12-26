import type { Rect, Vec2 } from "@/shared/types/gameGeometry.types";
import {
  circleHitsSolid,
  fieldNormalAt,
  groundFrictionBelow,
  rectHitsSolid,
  settleCircle,
  surfaceBelow,
  type TerrainGrid,
} from "@/features/arena/api/arenaApi";
import type { PlayerState } from "@/features/player/types/player.types";

/**
 * The blob's body: its boxes and centres from the feet point, and everything it asks the terrain
 * (does it fit, where does it rest, what is under its feet and beside it). The controller asks
 * only through here, so which way the body stands is known in this file and nowhere else
 * (planet-gravity).
 */

export const playerBody = (player: PlayerState): Rect => ({
  x: player.x - player.width / 2,
  y: player.y - player.height,
  w: player.width,
  h: player.height,
});

/**
 * Centre of the standing body: half its height up from the feet, against its own down. The one
 * place that turns a feet point into a centre (the crouched hurt box has its own: `hurtCenter`).
 */
export const bodyCenter = ({
  x,
  y,
  height,
  down,
}: Pick<PlayerState, "x" | "y" | "height" | "down">): Vec2 => ({
  x: x - down.x * (height / 2),
  y: y - down.y * (height / 2),
});

/** Height hits see: the full height, or the lower `crouchHeight` while crouched (crouch-sink D4). */
export const hurtHeight = (player: PlayerState): number =>
  player.crouching ? player.crouchHeight : player.height;

/**
 * What weapons, blasts and beams hit: the body box from the feet up `hurtHeight`. Terrain and
 * blob-to-blob collision keep the full `playerBody`.
 */
export const hurtBox = (player: PlayerState): Rect => {
  const h = hurtHeight(player);
  return { ...playerBody(player), y: player.y - h, h };
};

/** Centre of the hurt box: where hits, aim and burn effects centre on a blob (crouch-sink D4). */
export const hurtCenter = (player: PlayerState): Vec2 => {
  const box = hurtBox(player);
  return { x: player.x, y: box.y + box.h / 2 };
};

// ── Terrain ──────────────────────────────────────────────────────────────────

/**
 * Against terrain the body is a round bottom on the distance field (radius width / 2, the shape
 * that rides slopes) under a head box on the cells, inset half a sample at the sides and one
 * sample above the circle's center so cell steps never catch on a slope (slope-walking D7, A4).
 */
const bodyRadius = (player: PlayerState): number =>
  (player.width / 2) * (player.squeeze?.scale ?? 1);
/** The circle sits on the feet point; squeezed, it shrinks and stays on the feet (moving parts). */
const footCenter = (player: PlayerState): Vec2 =>
  bodyCenter(player.squeeze ? { ...player, height: bodyRadius(player) * 2 } : player);

function headBox(player: PlayerState, terrain: TerrainGrid): Rect {
  // Squeezed by a moving part, the blob is only its shrunken circle (no head box to catch).
  if (player.squeeze) {
    const center = footCenter(player);
    return { x: center.x - 0.5, y: center.y - 0.5, w: 1, h: 1 };
  }
  const side = terrain.cellSize / 2;
  return {
    x: player.x - player.width / 2 + side,
    y: player.y - player.height,
    w: player.width - side * 2,
    h: Math.max(0, player.height / 2 - terrain.cellSize),
  };
}

/** The body (round bottom + head box) overlaps terrain or a moving part. */
export function bodyHitsSolid(player: PlayerState, terrain: TerrainGrid): boolean {
  if (circleHitsSolid(terrain, { center: footCenter(player), radius: bodyRadius(player) })) {
    return true;
  }
  return rectHitsSolid(terrain, headBox(player, terrain));
}

/** The ground's outward normal at the body's round bottom. */
export const groundNormal = (player: PlayerState, terrain: TerrainGrid): Vec2 =>
  fieldNormalAt(terrain, footCenter(player));

/**
 * Where the feet would rest at `x` on ground at most `rise` above or `drop` below, head free;
 * "air" when there is none, "blocked" when the body does not fit there.
 */
export function restingY(
  player: PlayerState,
  at: { x: number; rise: number; drop: number },
  terrain: TerrainGrid
): number | "air" | "blocked" {
  const center = footCenter(player);
  const settled = settleCircle(
    terrain,
    { center: { x: at.x, y: center.y }, radius: bodyRadius(player) },
    at
  );
  if (settled.kind !== "ground") return settled.kind;
  // The feet sit this far under the circle's centre (less while a moving part squeezes the blob).
  const y = settled.centerY + (player.y - center.y);
  const head = headBox({ ...player, x: at.x, y }, terrain);
  return rectHitsSolid(terrain, head) ? "blocked" : y;
}

/**
 * Grip of the ground under the feet (the material's friction: ice ≈ 0.1, others 1); 1 in the
 * air. Scales grounded acceleration, braking and turning, so a blob on ice keeps sliding.
 */
export function gripUnderFeet(player: PlayerState, terrain: TerrainGrid): number {
  if (!player.grounded) return 1;
  const body = playerBody(player);
  return groundFrictionBelow(terrain, { x: body.x, y: player.y, w: body.w });
}

/** Wall within one unit of the body side while airborne: -1 / 1, else 0. */
export function wallBeside(player: PlayerState, terrain: TerrainGrid): -1 | 0 | 1 {
  if (player.grounded) return 0;
  const body = playerBody(player);
  const strip = { y: body.y + 2, w: 1, h: body.h - 4 };
  if (rectHitsSolid(terrain, { ...strip, x: body.x + body.w })) return 1;
  if (rectHitsSolid(terrain, { ...strip, x: body.x - 1 })) return -1;
  return 0;
}

/** Top of the first solid surface under the feet within `range`, or null. */
export function groundBelow(
  player: PlayerState,
  terrain: TerrainGrid,
  range: number
): number | null {
  if (player.grounded) return player.y;
  const body = playerBody(player);
  return surfaceBelow(terrain, { x: body.x, y: player.y, w: body.w, range });
}
