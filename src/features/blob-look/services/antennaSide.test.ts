import { describe, expect, it } from "vitest";
import { createAntennaSide, stepAntennaSide } from "@/features/blob-look/services/antennaSide";

const RIGHT = 0;
const UP = -Math.PI / 2;
const LEFT = Math.PI;

/** Steps an antenna through `angles`, 60 frames a second, `frames` each; the last place. */
const follow = (angles: readonly number[], { frames = 30, rolling = false } = {}): number => {
  const side = createAntennaSide();
  let nowMs = 0;
  let at = 0;
  for (const aimAngle of angles) {
    for (let i = 0; i < frames; i += 1) {
      at = stepAntennaSide(side, { aimAngle, rolling, nowMs });
      nowMs += 1000 / 60;
    }
  }
  return at;
};

describe("antennaSide", () => {
  it("should stand on the half the barrel does not point at when the aim is to a side", () => {
    expect(follow([RIGHT])).toBe(-1);
    expect(follow([LEFT])).toBe(1);
  });

  it("should stay where it is when the barrel points straight up", () => {
    expect(follow([RIGHT, UP])).toBe(-1);
    expect(follow([LEFT, UP])).toBe(1);
  });

  it("should swing over instead of jumping when the aim crosses to its side", () => {
    const midway = follow([RIGHT, LEFT], { frames: 4 });
    expect(midway).toBeGreaterThan(-1);
    expect(midway).toBeLessThan(1);
  });

  it("should not change sides when the blob rolls", () => {
    expect(follow([LEFT, RIGHT], { rolling: true })).toBe(1);
  });
});
