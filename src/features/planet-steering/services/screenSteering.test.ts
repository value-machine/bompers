import { describe, expect, it } from "vitest";
import type { PlanetSteering } from "@/features/planet-steering/types/planetSteering.types";
import type { PlayerInput } from "@/shared/types/gameInput.types";
import { EMPTY_PLAYER_INPUT } from "@/shared/utils/gameInputMapping";
import {
  createScreenSteering,
  type SteeredBody,
} from "@/features/planet-steering/services/screenSteering";

/** One steerer; a call is one frame, 1 s after the last unless `gap` says so. */
const steerer = () => {
  const { steer } = createScreenSteering();
  let seconds = 0;
  return (
    steering: PlanetSteering,
    inputs: PlayerInput[],
    bodies: readonly SteeredBody[],
    gap = 1
  ) => {
    seconds += gap;
    return steer(steering, inputs, { bodies, seconds });
  };
};
const input = (moveX: number): PlayerInput => ({ ...EMPTY_PLAYER_INPUT, moveX });
/** A blob in slot 0 whose feet point `degrees` clockwise from straight down. */
const turned = (degrees: number) => {
  const angle = (degrees * Math.PI) / 180;
  return [{ slot: 0, down: { x: -Math.sin(angle), y: Math.cos(angle), strength: 1 } }];
};
const TOP = turned(0);
const UNDERNEATH = turned(180);

describe("createScreenSteering", () => {
  it("should leave every input as it is when the setting is along the ground", () => {
    const inputs = [input(1)];
    expect(steerer()("ground", inputs, UNDERNEATH)).toBe(inputs);
  });

  it("should turn left and right around when a run starts head down", () => {
    const steer = steerer();
    expect(steer("screen", [input(0.6)], UNDERNEATH)[0]?.moveX).toBe(-0.6);
    expect(steer("screen", [input(-1)], UNDERNEATH)[0]?.moveX).toBe(1);
  });

  it("should keep a run's way round when the stick is held past the planet's side", () => {
    const steer = steerer();
    const ways = [0, 60, 120, 180, 240, 300, 360].map(
      (degrees) => steer("screen", [input(1)], turned(degrees))[0]?.moveX
    );
    expect(ways).toEqual([1, 1, 1, 1, 1, 1, 1]);
  });

  it("should read the screen again when the stick is let go or changes side", () => {
    const steer = steerer();
    steer("screen", [input(1)], TOP);
    // Changed side underneath: screen left is the blob's own right there.
    expect(steer("screen", [input(-1)], UNDERNEATH)[0]?.moveX).toBe(1);
    steer("screen", [input(0)], UNDERNEATH);
    steer("screen", [input(0)], UNDERNEATH);
    expect(steer("screen", [input(1)], UNDERNEATH)[0]?.moveX).toBe(-1);
  });

  it("should keep the run when the stick only wobbles", () => {
    const steer = steerer();
    const frame = 1 / 60;
    steer("screen", [input(1)], TOP);
    // Slack for two frames, a touch to the other side, then held again: still the same way round.
    const wobble = [0, 0, -0.2, 1, 0, 1].map(
      (moveX) => steer("screen", [input(moveX)], UNDERNEATH, frame)[0]?.moveX
    );
    expect(wobble).toEqual([0, 0, -0.2, 1, 0, 1]);
  });

  it("should turn a gentle change of side into a new run when it lasts", () => {
    const steer = steerer();
    steer("screen", [input(1)], TOP);
    steer("screen", [input(-0.2)], UNDERNEATH, 0.02);
    expect(steer("screen", [input(-0.2)], UNDERNEATH, 0.1)[0]?.moveX).toBe(0.2);
  });

  it("should read the screen again when the blob comes back or the setting was changed", () => {
    const steer = steerer();
    steer("screen", [input(1)], TOP);
    steer("screen", [input(1)], []);
    expect(steer("screen", [input(1)], UNDERNEATH)[0]?.moveX).toBe(-1);
    steer("ground", [input(1)], TOP);
    expect(steer("screen", [input(1)], TOP)[0]?.moveX).toBe(1);
  });

  it("should keep every player's own run when several hold the stick", () => {
    const steer = steerer();
    const bodies = [...TOP, ...UNDERNEATH.map((body) => ({ ...body, slot: 1 }))];
    const moves = steer("screen", [input(1), input(1)], bodies).map(({ moveX }) => moveX);
    expect(moves).toEqual([1, -1]);
  });

  it("should leave the aim on the screen when the run is turned around", () => {
    const aimed = { ...input(1), aimX: 1, aimY: 0.5 };
    const [out] = steerer()("screen", [aimed], UNDERNEATH);
    expect(out).toEqual({ ...aimed, moveX: -1 });
  });
});
