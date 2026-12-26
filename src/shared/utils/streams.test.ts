import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import type { Stream } from "@/shared/types/stream.types";
import { fallStep } from "@/shared/utils/dropMotion";
import { flowOf, streamAt } from "@/shared/utils/streams";

const straight: Stream = {
  points: Array.from({ length: 31 }, (_, i) => ({ x: i * 10, y: 0 })),
  closed: false,
  width: 80,
  speed: 1,
  colorId: "milk",
};
const world = { ...DEFAULT_GAME_TUNABLES.world, streams: [straight] };

describe("streams", () => {
  it("should hold in the middle, let go toward the edge and not reach outside", () => {
    expect(streamAt(world, { x: 150, y: 0 })).toMatchObject({ dir: { x: 1, y: 0 }, grip: 1 });
    const nearEdge = streamAt(world, { x: 150, y: 36 })!;
    expect(nearEdge.grip).toBeGreaterThan(0);
    expect(nearEdge.grip).toBeLessThan(0.5);
    expect(streamAt(world, { x: 150, y: 41 })).toBeNull();
  });

  it("should end square when an open stream stops", () => {
    expect(streamAt(world, { x: 299, y: 0 })).not.toBeNull();
    expect(streamAt(world, { x: 302, y: 0 })).toBeNull();
    expect(streamAt(world, { x: -2, y: 10 })).toBeNull();
  });

  it("should flow on from the last point to the first when the stream is a loop", () => {
    const points = [
      { x: 0, y: 0 },
      { x: 200, y: 0 },
      { x: 200, y: 200 },
      { x: 0, y: 200 },
    ];
    const loop = { ...world, streams: [{ ...straight, points, closed: true }] };
    expect(streamAt(loop, { x: 0, y: 100 })!.dir).toEqual({ x: 0, y: -1 });
  });

  it("should carry along the flow and back to the middle when off it", () => {
    const flow = flowOf(streamAt(world, { x: 150, y: 20 })!, world);
    expect(flow.x).toBeCloseTo(world.stream.speed);
    expect(flow.y).toBeLessThan(0);
  });

  it("should carry a drop sideways instead of down, but not one that sinks", () => {
    const at = { x: 150, y: 0 };
    const afloat = fallStep(at, 0, { world, dt: 1 / 120 });
    expect(afloat.floats).toBe(true);
    expect(afloat.move.x).toBeCloseTo((world.stream.speed * world.stream.looseShare) / 120);
    expect(afloat.move.y).toBeCloseTo(0);
    const bomb = fallStep(at, 0, { world, dt: 1 / 120, sinks: true });
    expect(bomb.move.x).toBe(0);
    expect(bomb.move.y).toBeGreaterThan(0);
  });
});
