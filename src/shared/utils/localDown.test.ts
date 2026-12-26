import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import { downAt, fromBody, toBody } from "@/shared/utils/localDown";

const planet = (x: number) => ({ x, y: 0, radius: 100, pull: 1 });

const world = { ...DEFAULT_GAME_TUNABLES.world, gravity: 1000 };

describe("downAt", () => {
  it("should point straight down with the match's gravity when there are no sources", () => {
    expect(downAt(world, { x: 5, y: 9 })).toEqual({ x: 0, y: 1, strength: 1000 });
  });

  it("should point at the planet and pull fully at its surface when there is one", () => {
    const down = downAt({ ...world, sources: [planet(0)] }, { x: 0, y: 114 });
    expect(down.y).toBeCloseTo(-1);
    expect(down.strength).toBeCloseTo(1000);
    const far = downAt({ ...world, sources: [planet(0)] }, { x: 0, y: 400 });
    expect(far.strength).toBeLessThan(400);
  });

  it("should add the pulls of all planets when there are several", () => {
    const two = { ...world, sources: [planet(-300), planet(300)] };
    // Halfway and a little below: the sideways pulls cancel, what is left points up between them.
    const down = downAt(two, { x: 0, y: 50 });
    expect(down.x).toBeCloseTo(0);
    expect(down.y).toBeCloseTo(-1);
  });

  it("should point straight into the ground when standing on a planet beside another", () => {
    const down = downAt({ ...world, sources: [planet(-300), planet(300)] }, { x: -300, y: -114 });
    expect(down.x).toBeCloseTo(0);
    expect(down.strength).toBeCloseTo(1000);
  });

  it("should still pull a little to a planet when the pulls cancel exactly", () => {
    const down = downAt({ ...world, sources: [planet(-300), planet(300)] }, { x: 0, y: 0 });
    expect(Math.abs(down.x)).toBe(1);
    expect(down.strength).toBeCloseTo(world.planets.minPull * world.gravity);
  });
});

describe("toBody and fromBody", () => {
  it("should see a planet's clockwise as right when the body stands on its side", () => {
    // On the right side of a planet: down points left, clockwise is down the screen.
    const down = { x: -1, y: 0 };
    expect(fromBody(down, { x: 1, y: 0 })).toEqual({ x: 0, y: 1 });
    const v = { x: 30, y: -7 };
    expect(toBody(down, fromBody(down, v))).toEqual(v);
  });
});
