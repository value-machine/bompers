import type { Rect } from "@/shared/types/gameGeometry.types";

/** Where one bubble wants to be, screen px. */
export interface BubbleWish {
  slot: number;
  /** The blob's middle. */
  x: number;
  /** Top of what floats over the blob's head (its hearts), and its feet. */
  headY: number;
  feetY: number;
  w: number;
  h: number;
}

export interface BubbleArea extends Rect {
  /** Room for the tail between a bubble and its blob. */
  tail: number;
  /** Least distance between two bubbles. */
  gap: number;
}

export interface BubblePlace {
  slot: number;
  /** The bubble's box, screen px. */
  box: Rect;
  /** Under the blob: there was no room above it. */
  below: boolean;
}

export const rectsOverlap = (a: Rect, b: Rect, gap = 0): boolean =>
  a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

/** Moves `box` away from the blob (up, or down when `below`) until it is clear of `placed`. */
function stack(box: Rect, placed: readonly Rect[], at: { below: boolean; gap: number }): Rect {
  // Nearest obstacle first, so one pass clears them all.
  const nearest = [...placed].sort((a, b) => (at.below ? a.y - b.y : b.y - a.y));
  return nearest.reduce((free, other) => {
    if (!rectsOverlap(free, other, at.gap)) return free;
    return { ...free, y: at.below ? other.y + other.h + at.gap : other.y - free.h - at.gap };
  }, box);
}

/**
 * Places the bubbles of blobs that stand close together (teaching-bubbles D8, D9): each over its
 * own blob, kept inside `area`, stacked upward where they would overlap. One that does not fit
 * above goes under its blob and stacks downward. The order given decides who sits closest, so
 * keep it the same from frame to frame.
 */
export function placeBubbles(wishes: readonly BubbleWish[], area: BubbleArea): BubblePlace[] {
  const places: BubblePlace[] = [];
  for (const { slot, x, headY, feetY, w, h } of wishes) {
    const left = Math.max(area.x, Math.min(area.x + area.w - w, x - w / 2));
    const boxes = places.map((place) => place.box);
    const above = stack({ x: left, y: headY - area.tail - h, w, h }, boxes, {
      below: false,
      gap: area.gap,
    });
    const below = above.y < area.y;
    const box = below
      ? stack({ x: left, y: Math.max(area.y, feetY + area.tail), w, h }, boxes, {
          below,
          gap: area.gap,
        })
      : above;
    places.push({ slot, box, below });
  }
  return places;
}
