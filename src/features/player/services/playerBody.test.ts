import { describe, expect, it } from "vitest";
import { bodyCenter } from "@/features/player/services/playerBody";

const feet = { x: 100, y: 200, height: 28 };

describe("bodyCenter", () => {
  it("should sit half a height above the feet when down is straight down", () => {
    const down = { x: 0, y: 1, strength: 1400 };
    expect(bodyCenter({ ...feet, down })).toEqual({ x: 100, y: 186 });
  });

  it("should sit half a height away from the ground when down points sideways or up", () => {
    const right = { x: 1, y: 0, strength: 700 };
    const up = { x: 0, y: -1, strength: 700 };
    expect(bodyCenter({ ...feet, down: right })).toEqual({ x: 86, y: 200 });
    expect(bodyCenter({ ...feet, down: up })).toEqual({ x: 100, y: 214 });
  });
});
