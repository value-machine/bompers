import { describe, expect, it } from "vitest";
import { EMPTY_PLAYER_INPUT } from "@/shared/utils/gameInputMapping";
import {
  createStickSteering,
  type SteeredBody,
} from "@/features/planet-steering/services/stickSteering";

const rad = (degrees: number): number => (degrees * Math.PI) / 180;

/** The stick pushed to `degrees` on the screen: 0 = right, 90 = down. */
const stickTo = (degrees: number, strength = 1) => ({
  x: Math.cos(rad(degrees)) * strength,
  y: Math.sin(rad(degrees)) * strength,
});

/** A blob in slot 0 on the side of a planet that lies `degrees` from its middle (-90 = on top). */
const bodyAt = (degrees: number, more: Partial<SteeredBody> = {}): SteeredBody => ({
  slot: 0,
  down: { x: -Math.cos(rad(degrees)), y: -Math.sin(rad(degrees)), strength: 1 },
  grounded: true,
  vx: 0,
  vy: 0,
  facing: 1,
  rollHoldButton: null,
  ...more,
});

/** One steerer; a call is one sim step of one player. `to` = null: the stick let go. */
const steerer = () => {
  const { steer } = createStickSteering();
  return (to: number | null, body: SteeredBody, strength = 1) => {
    const stick = to === null ? { x: 0, y: 0 } : stickTo(to, strength);
    const input = { ...EMPTY_PLAYER_INPUT, stick };
    return steer("stick", [input], { bodies: [body], isRound: true })[0]!;
  };
};

const EIGHT = [0, 45, 90, 135, 180, 225, 270, 315];

describe("createStickSteering", () => {
  it("should run to the side the stick points to, on every side of a planet", () => {
    for (const place of EIGHT) {
      // Clockwise is the body's own right.
      expect(steerer()(place + 90, bodyAt(place)).moveX).toBeCloseTo(1);
      expect(steerer()(place - 90, bodyAt(place)).moveX).toBeCloseTo(-1);
    }
  });

  it("should crouch when the stick is pushed toward the planet, and stand when away", () => {
    for (const place of EIGHT) {
      expect(steerer()(place + 180, bodyAt(place))).toMatchObject({ crouch: true, moveX: 0 });
      expect(steerer()(place, bodyAt(place))).toMatchObject({ crouch: false, moveX: 0 });
    }
  });

  it("should run as fast as the stick is pushed, however the ground lies", () => {
    expect(steerer()(0, bodyAt(-40), 0.6).moveX).toBeCloseTo(0.6);
    expect(steerer()(0, bodyAt(-90), 0.6).moveX).toBeCloseTo(0.6);
  });

  it("should stop near the place it is pushed to and only leave again well past it", () => {
    const steer = steerer();
    const moves = [-30, -10, -6, 6, 12, 20].map((place) =>
      Math.sign(steer(0, bodyAt(place)).moveX)
    );
    expect(moves.map((move) => move + 0)).toEqual([1, 1, 0, 0, 0, -1]);
  });

  it("should not crouch when a stick held through a flight points toward the planet it lands on", () => {
    const steer = steerer();
    steer(0, bodyAt(0, { grounded: false }));
    steer(0, bodyAt(180, { grounded: false }));
    const landed = steer(0, bodyAt(180));
    expect(landed.crouch).toBe(false);
    // It runs on, round to where the stick points, and keeps to the way it took.
    expect(Math.abs(landed.moveX)).toBeCloseTo(1);
    expect(steer(0, bodyAt(181)).moveX).toBeCloseTo(landed.moveX);
    expect(steer(0, bodyAt(179)).moveX).toBeCloseTo(landed.moveX);
    // Let go and pushed again: now it means the planet.
    steer(null, bodyAt(180));
    expect(steer(0, bodyAt(180)).crouch).toBe(true);
  });

  it("should crouch on landing when the stick was pushed down in the air", () => {
    const steer = steerer();
    steer(90, bodyAt(-90, { grounded: false }));
    expect(steer(90, bodyAt(-90)).crouch).toBe(true);
  });

  it("should not flicker between crouching and running at the edge of the crouch zone", () => {
    const steer = steerer();
    const crouches = [90, 48, 44, 48, 36, 45].map((to) => steer(to, bodyAt(-90)).crouch);
    expect(crouches).toEqual([true, true, true, true, false, false]);
  });

  it("should keep a crouch roll going until it is where the stick points", () => {
    const steer = steerer();
    expect(steer(60, bodyAt(-90))).toMatchObject({
      crouch: true,
      moveX: expect.closeTo(0.5) as number,
    });
    const rolling = (place: number) => {
      const v = { vx: -Math.sin(rad(place)), vy: Math.cos(rad(place)) };
      return steer(60, bodyAt(place, { ...v, rollHoldButton: "crouch" }));
    };
    expect(rolling(-60).crouch).toBe(true);
    expect(rolling(0).crouch).toBe(true);
    expect(rolling(50).crouch).toBe(false);
  });

  it("should steer in the air to the side the stick is pushed, and hurry down toward the planet", () => {
    const air = (place: number) => steerer()(0, bodyAt(place, { grounded: false }));
    expect(air(-90).moveX).toBeCloseTo(1);
    // Underneath, the body's own right is the screen's left.
    expect(air(90).moveX).toBeCloseTo(-1);
    expect(air(180).moveX).toBeCloseTo(0);
    expect(air(180).moveY).toBeCloseTo(1);
    expect(air(0).moveX).toBeCloseTo(0);
    expect(air(0).moveY).toBeCloseTo(-1);
  });

  it("should leave computers, levels without planets and the other setting as they are", () => {
    const { steer } = createStickSteering();
    const keys = [{ ...EMPTY_PLAYER_INPUT, moveX: 1, crouch: true }];
    const pad = [{ ...keys[0]!, stick: stickTo(0) }];
    const bodies = [bodyAt(90)];
    expect(steer("stick", keys, { bodies, isRound: true })).toEqual(keys);
    expect(steer("stick", pad, { bodies, isRound: false })).toBe(pad);
    expect(steer("ground", pad, { bodies, isRound: true })).toBe(pad);
  });

  it("should begin afresh when the setting is switched or the blob comes back", () => {
    const { steer } = createStickSteering();
    const pad = [{ ...EMPTY_PLAYER_INPUT, stick: stickTo(0) }];
    const crouches = (bodies: SteeredBody[]) =>
      steer("stick", pad, { bodies, isRound: true })[0]!.crouch;
    crouches([bodyAt(0)]);
    expect(crouches([bodyAt(180)])).toBe(false);
    steer("ground", pad, { bodies: [], isRound: true });
    expect(crouches([bodyAt(180)])).toBe(true);
    crouches([bodyAt(0)]);
    crouches([]);
    expect(crouches([bodyAt(180)])).toBe(true);
  });

  it("should leave the aim on the screen and stop at once when the stick is let go", () => {
    const { steer } = createStickSteering();
    const aimed = { ...EMPTY_PLAYER_INPUT, stick: { x: 0, y: 0 }, aimX: 1, aimY: 0.5, moveX: 0.1 };
    const [out] = steer("stick", [aimed], { bodies: [bodyAt(90)], isRound: true });
    expect(out).toMatchObject({ aimX: 1, aimY: 0.5, moveX: 0, crouch: false });
  });
});
