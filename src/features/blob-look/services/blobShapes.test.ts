import { describe, expect, it } from "vitest";
import { drawShutEye } from "@/features/blob-look/services/blobShapes";

/** Horizontal extent of a shut eye's chevron: where its open ends and its point lie. */
const extent = (side: -1 | 1) => {
  const bounds = drawShutEye(1, side).getLocalBounds();
  return { left: bounds.minX, right: bounds.maxX };
};

describe("drawShutEye", () => {
  it("should point the left eye's chevron right, toward the nose, when squeezed shut (>)", () => {
    const { left, right } = extent(-1);
    // The open ends reach farther out (left) than the point reaches in (right).
    expect(Math.abs(left)).toBeGreaterThan(Math.abs(right));
  });

  it("should point the right eye's chevron left, toward the nose, when squeezed shut (<)", () => {
    const { left, right } = extent(1);
    expect(Math.abs(right)).toBeGreaterThan(Math.abs(left));
  });
});
