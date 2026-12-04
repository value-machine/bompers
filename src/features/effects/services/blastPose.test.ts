import { describe, expect, it } from "vitest";
import { isInJuiceWindow } from "@/shared/config/gameJuice";
import { BLAST_PUFFS, BLAST_TIMING, blastPose } from "@/features/effects/services/blastPose";

const ROCKET = { radius: 64, seed: 3 };

/** Farthest drawn point of the blast from its centre. */
const extent = (age: number, blast = ROCKET): number => {
  const pose = blastPose(age, blast);
  return Math.max(
    pose.flash,
    pose.hub,
    ...pose.puffs.map((puff) => (puff.radius > 0 ? Math.hypot(puff.x, puff.y) + puff.radius : 0))
  );
};

describe("blastPose", () => {
  it("should keep every duration inside its juice window when the scale is checked", () => {
    expect(isInJuiceWindow("flash", BLAST_TIMING.flashSeconds)).toBe(true);
    expect(isInJuiceWindow("effect", BLAST_TIMING.fireSeconds)).toBe(true);
    expect(isInJuiceWindow("linger", BLAST_TIMING.smokeSeconds)).toBe(true);
  });

  it("should show the flash at the full blast radius when the blast goes off", () => {
    expect(blastPose(0, ROCKET).flash).toBe(64);
    expect(blastPose(BLAST_TIMING.flashSeconds, ROCKET).flash).toBe(0);
  });

  it("should burst the fire puffs out to about the blast radius when it peaks", () => {
    const peak = extent(0.11);
    expect(peak).toBeGreaterThan(64 * 0.85);
    expect(peak).toBeLessThan(64 * 1.35);
    expect(blastPose(0.11, ROCKET).smoke).toBe(false);
  });

  it("should turn the fire into smoke and end it when the fire window is over", () => {
    const pose = blastPose(BLAST_TIMING.fireSeconds, ROCKET);
    expect(pose.smoke).toBe(true);
    expect(pose.hub).toBe(0);
    expect(pose.core).toBe(0);
    expect(pose.puffs.every((puff) => puff.heart.radius === 0)).toBe(true);
    expect(pose.puffs.some((puff) => puff.radius > 0)).toBe(true);
  });

  it("should draw nothing when the smoke time is up", () => {
    expect(extent(BLAST_TIMING.smokeSeconds)).toBe(0);
    expect(blastPose(BLAST_TIMING.smokeSeconds, ROCKET).core).toBe(0);
  });

  it("should scale the whole shape with the radius when the blast is bigger or smaller", () => {
    for (const age of [0, 0.06, 0.11, 0.25, 0.4]) {
      expect(extent(age, { radius: 128, seed: 3 })).toBeCloseTo(2 * extent(age), 6);
      expect(extent(age, { radius: 32, seed: 3 })).toBeCloseTo(0.5 * extent(age), 6);
    }
  });

  it("should put puffs both under and over the players when a blob stands in the blast", () => {
    const { puffs } = blastPose(0.11, ROCKET);
    expect(puffs).toHaveLength(BLAST_PUFFS);
    expect(puffs.filter((puff) => puff.front).length).toBe(3);
    expect(puffs.filter((puff) => !puff.front).length).toBe(4);
  });
});
