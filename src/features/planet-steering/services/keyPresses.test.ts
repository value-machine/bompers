import { describe, expect, it } from "vitest";
import type { MoveKeys, PlayerInput } from "@/shared/types/gameInput.types";
import { EMPTY_PLAYER_INPUT } from "@/shared/utils/gameInputMapping";
import {
  createStickSteering,
  type SteeredBody,
} from "@/features/planet-steering/services/stickSteering";

const rad = (degrees: number): number => (degrees * Math.PI) / 180;

/** A blob in slot 0 on the side of a planet that lies `degrees` from its middle (-90 = on top). */
const bodyAt = (degrees: number, grounded = true): SteeredBody => ({
  slot: 0,
  down: { x: -Math.cos(rad(degrees)), y: -Math.sin(rad(degrees)), strength: 1 },
  grounded,
  vx: 0,
  vy: 0,
  facing: 1,
  rollHoldButton: null,
});

type Key = keyof MoveKeys;
const NONE: MoveKeys = { up: false, down: false, left: false, right: false, jump: false };
const holding = (...held: Key[]): PlayerInput => ({
  ...EMPTY_PLAYER_INPUT,
  keys: held.reduce((keys, key) => ({ ...keys, [key]: true }), NONE),
});

/** One keyboard player, no key down yet; a call is one sim step. */
const keyboard = () => {
  const steering = createStickSteering();
  const step = (body: SteeredBody, ...held: Key[]): PlayerInput =>
    steering.steer("stick", [holding(...held)], { bodies: [body], isRound: true })[0]!;
  step(bodyAt(-90));
  return { step, steering };
};

describe("createStickSteering with a keyboard", () => {
  it("should jump with one key beside an axis, and with either of two half way between", () => {
    const jumps = (place: number, key: Key) => keyboard().step(bodyAt(place), key).jump;
    for (const place of [-90, -60]) {
      expect([jumps(place, "up"), jumps(place, "right")]).toEqual([true, false]);
    }
    expect([jumps(-45, "up"), jumps(-45, "right")]).toEqual([true, true]);
    for (const place of [-30, 0, 30]) {
      expect([jumps(place, "up"), jumps(place, "right")]).toEqual([false, true]);
      expect(jumps(place, "jump")).toBe(true);
    }
  });

  it("should keep running half way with the held key while a fresh press of the other jumps", () => {
    const { step } = keyboard();
    step(bodyAt(-90), "right");
    expect(step(bodyAt(-45), "right")).toMatchObject({ jump: false, moveX: 1 });
    expect(step(bodyAt(-45), "right", "up").jump).toBe(true);
  });

  it("should keep a jump held until its key is let go, whichever way the blob turns", () => {
    const { step } = keyboard();
    const held = [-90, -45, 0, 90].map((place, i) => step(bodyAt(place, i === 0), "up").jump);
    expect(held).toEqual([true, true, true, true]);
    expect(step(bodyAt(90, false)).jump).toBe(false);
  });

  it("should count two keys pressed almost together as one jump", () => {
    const { step } = keyboard();
    step(bodyAt(-45), "up");
    const jumps = [1, 2, 3].map(() => step(bodyAt(-45, false), "up", "right").jump);
    expect(jumps).toEqual([true, true, true]);
  });

  it("should press again when the key that jumped has come to point another way", () => {
    const { step } = keyboard();
    step(bodyAt(-90), "up");
    // Flown round to the right side with up still held: now right points away.
    step(bodyAt(0, false), "up");
    expect(step(bodyAt(0, false), "up", "right").jump).toBe(false);
    expect(step(bodyAt(0, false), "up", "right").jump).toBe(true);
    expect(step(bodyAt(0, false), "up", "right").jump).toBe(true);
  });

  it("should make the whole press when its key is already up again one step later", () => {
    const { step } = keyboard();
    step(bodyAt(-90), "up");
    step(bodyAt(0), "up", "right");
    expect(step(bodyAt(0), "up").jump).toBe(true);
    expect(step(bodyAt(0), "up").jump).toBe(false);
  });

  it("should only crouch, not roll, with a single key toward the planet", () => {
    const { step } = keyboard();
    expect(step(bodyAt(-60), "down")).toMatchObject({ crouch: true, moveX: 0 });
    expect(step(bodyAt(-60), "down", "right").moveX).toBeGreaterThan(0.5);
  });

  it("should not crouch when another key is let go and the one left points to the planet", () => {
    const { step } = keyboard();
    step(bodyAt(0, false), "right", "up");
    step(bodyAt(180), "right", "up");
    expect(step(bodyAt(180), "right").crouch).toBe(false);
    step(bodyAt(180));
    expect(step(bodyAt(180), "right").crouch).toBe(true);
  });

  it("should stand still when opposite keys are held, and still jump with one of them", () => {
    const { step } = keyboard();
    step(bodyAt(0), "left");
    expect(step(bodyAt(0), "left", "right")).toMatchObject({ jump: true, moveX: 0, crouch: false });
  });

  it("should start nothing with keys that were down before the round or pressed in the menu", () => {
    const fresh = createStickSteering();
    const moment = { bodies: [bodyAt(-90)], isRound: true };
    const first = fresh.steer("stick", [holding("up", "jump")], moment)[0]!;
    expect(first.jump).toBe(false);

    const { step, steering } = keyboard();
    step(bodyAt(-90), "down");
    steering.resume([holding("down", "jump")]);
    // The crouch goes on; the Space that closed the menu does not jump.
    expect(step(bodyAt(-90), "down", "jump")).toMatchObject({ jump: false, crouch: true });
    step(bodyAt(-90), "down");
    expect(step(bodyAt(-90), "down", "jump").jump).toBe(true);
  });

  it("should go along the ground as the keys say when the setting is switched, and back", () => {
    const { step, steering } = keyboard();
    step(bodyAt(0), "up");
    const moment = { bodies: [bodyAt(0)], isRound: true };
    const ground = [{ ...holding("up"), jump: true }];
    expect(steering.steer("ground", ground, moment)).toBe(ground);
    // Switched back with up still down: it runs and does not jump.
    expect(step(bodyAt(0), "up")).toMatchObject({ jump: false, moveX: -1 });
    expect(step(bodyAt(0), "up", "right").jump).toBe(true);
  });

  it("should leave keyboards alone on levels without planets", () => {
    const { steering } = keyboard();
    const inputs = [{ ...holding("up", "right"), jump: true, moveX: 1 }];
    expect(steering.steer("stick", inputs, { bodies: [], isRound: false })).toBe(inputs);
  });
});
