import { describe, expect, it } from "vitest";
import { fallSpeed, tickDropTimer } from "@/shared/utils/dropMotion";

describe("dropMotion", () => {
  it("should add gravity and stop at the max fall speed when a body falls", () => {
    const world = { gravity: 1000, maxFallSpeed: 500 };
    expect(fallSpeed(0, world, 0.1)).toBe(100);
    expect(fallSpeed(480, world, 0.1)).toBe(500);
  });

  it("should restart the timer and report a drop due only when below the max active", () => {
    const schedule = { intervalSeconds: 2, maxActive: 1 };
    expect(tickDropTimer(1, { schedule, active: 0, dt: 0.5 })).toEqual({ timer: 0.5, due: false });
    expect(tickDropTimer(0.1, { schedule, active: 0, dt: 0.5 })).toEqual({ timer: 2, due: true });
    expect(tickDropTimer(0.1, { schedule, active: 1, dt: 0.5 })).toEqual({ timer: 2, due: false });
  });
});
