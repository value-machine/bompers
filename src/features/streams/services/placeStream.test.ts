import { describe, expect, it } from "vitest";
import {
  placeStream,
  STREAM_LIMITS,
  type StreamRequest,
} from "@/features/streams/services/placeStream";
import { readPathLine } from "@/features/streams/services/streamPath";

const request = (path: string, more: Partial<StreamRequest> = {}): StreamRequest => ({
  path,
  width: null,
  speed: null,
  colorId: null,
  isColor: (id) => id === "milk",
  isGround: () => false,
  drains: [],
  ...more,
});

const lineOf = (d: string) => {
  const line = readPathLine(d);
  if (typeof line === "string") throw new Error(line);
  return line;
};

describe("readPathLine", () => {
  it("should end where the path ends when every command is used, capital or small", () => {
    const { points } = lineOf(
      "M10 10 l10,0 h10 V30 c0 10 10 20 20 20 s20 10 20 20 q10 0 10 10 t10 10 a10 10 0 0 1 10 10"
    );
    expect(points[0]).toEqual({ x: 10, y: 10 });
    const end = points[points.length - 1]!;
    expect(end.x).toBeCloseTo(100);
    expect(end.y).toBeCloseTo(100);
  });

  it("should keep to the circle when a ring is drawn as two arcs", () => {
    const { points, closed } = lineOf("M0 -100 A100 100 0 0 1 0 100 A100 100 0 0 1 0 -100 Z");
    expect(closed).toBe(true);
    for (const { x, y } of points) expect(Math.hypot(x, y)).toBeCloseTo(100, 6);
    // Clockwise on the page: sweep 1 goes to the right first.
    expect(points[5]!.x).toBeGreaterThan(0);
  });

  it("should say what is wrong when the path is no single usable line", () => {
    for (const d of ["", "L10 10", "M0 0 L10", "M0 0 L10 10 M20 20 L30 30", "M0 0 L9 9 Z L1 1"]) {
      expect(typeof readPathLine(d)).toBe("string");
    }
  });
});

describe("placeStream", () => {
  it("should space the points evenly and keep both ends when the line is open", () => {
    const { stream, notes } = placeStream(request("M0 0 L200 0 L200 400"));
    expect(notes).toEqual([]);
    const { points, closed, width, speed, colorId } = stream!;
    expect(closed).toBe(false);
    expect([width, speed, colorId]).toEqual([
      STREAM_LIMITS.width.fallback,
      STREAM_LIMITS.speed.fallback,
      STREAM_LIMITS.defaultColor,
    ]);
    expect(points[0]).toEqual({ x: 0, y: 0 });
    expect(points[points.length - 1]).toEqual({ x: 200, y: 400 });
    for (let i = 1; i < points.length; i += 1) {
      const gap = Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
      expect(gap).toBeLessThan(16);
    }
  });

  it("should make a loop when the line ends where it began", () => {
    for (const end of ["Z", "L0 0"]) {
      const { stream } = placeStream(request(`M0 0 L200 0 L200 200 ${end}`));
      expect(stream!.closed).toBe(true);
      expect(stream!.points[stream!.points.length - 1]).not.toEqual({ x: 0, y: 0 });
    }
  });

  it("should keep width and speed in range and say so when they are not", () => {
    const more = { width: "900", speed: "fast", colorId: "nope" };
    const { stream, notes } = placeStream(request("M0 0 L300 0", more));
    expect(stream).toMatchObject({ width: STREAM_LIMITS.width.max, speed: 1, colorId: "frost" });
    expect(notes).toHaveLength(3);
  });

  it("should leave the stream out when it runs past a drain or is too short", () => {
    const drains = [{ x: 150, y: 100, radius: 30, pull: 1, isDrain: true }];
    expect(placeStream(request("M0 0 L300 0", { drains })).stream).toBeNull();
    expect(placeStream(request("M0 0 L50 0")).stream).toBeNull();
  });

  it("should keep the stream but warn when it runs through solid ground", () => {
    const { stream, notes } = placeStream(
      request("M0 0 L300 0", { isGround: ({ x }) => x > 100 && x < 200 })
    );
    expect(stream).not.toBeNull();
    expect(notes[0]).toContain("solid ground");
  });
});
