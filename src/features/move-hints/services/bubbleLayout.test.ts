import { describe, expect, it } from "vitest";
import {
  placeBubbles,
  rectsOverlap,
  type BubbleArea,
  type BubbleWish,
} from "@/features/move-hints/services/bubbleLayout";

const area: BubbleArea = { x: 8, y: 110, w: 1264, h: 600, tail: 14, gap: 6 };
const wish = (slot: number, x: number, headY = 400): BubbleWish => ({
  slot,
  x,
  headY,
  feetY: headY + 80,
  w: 200,
  h: 44,
});

describe("placeBubbles", () => {
  it("should centre a bubble over its blob when there is room", () => {
    expect(placeBubbles([wish(0, 600)], area)).toEqual([
      { slot: 0, box: { x: 500, y: 342, w: 200, h: 44 }, below: false },
    ]);
  });

  it("should keep every bubble clear of the others when four blobs stand close together", () => {
    const places = placeBubbles(
      [wish(0, 600), wish(1, 630, 390), wish(2, 570), wish(3, 610, 405)],
      area
    );
    places.forEach((a, i) => {
      for (const b of places.slice(i + 1))
        expect(rectsOverlap(a.box, b.box, area.gap - 1)).toBe(false);
    });
    expect(places.every((place) => !place.below && place.box.y >= area.y)).toBe(true);
  });

  it("should stay on screen when the blob is at the edge", () => {
    const [left, right] = placeBubbles([wish(0, 10), wish(1, 1275)], area);
    expect(left?.box.x).toBe(area.x);
    expect((right?.box.x ?? 0) + 200).toBe(area.x + area.w);
  });

  it("should go under the blob when the HUD cards leave no room above it", () => {
    const [place] = placeBubbles([wish(0, 600, 130)], area);
    expect(place).toMatchObject({ below: true, box: { y: 224 } });
  });
});
