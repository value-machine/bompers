import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { PlayerInput, PlayerInputs, RollButton } from "@/shared/types/gameInput.types";
import type { LocalDown } from "@/shared/types/localDown.types";
import { toBody } from "@/shared/utils/localDown";
import {
  meetKeys,
  readKeys,
  resumeKeys,
  type KeyMemory,
} from "@/features/planet-steering/services/keyPresses";
import type { PlanetSteering } from "@/features/planet-steering/types/planetSteering.types";

/** A blob that can be steered now, and what the translation goes by. */
export interface SteeredBody {
  slot: number;
  down: LocalDown;
  grounded: boolean;
  vx: number;
  vy: number;
  facing: number;
  /** The button that keeps its roll going, if any. */
  rollHoldButton: RollButton | null;
}

const rad = (degrees: number): number => (degrees * Math.PI) / 180;

/** All angles are between the stick and the way away from the planet (0) or toward it. */
export const STICK_STEERING = {
  /** A blob this near the place it is pushed to stops there; it sets off again past `leave`. */
  rest: { enter: rad(8), leave: rad(16) },
  /** The crouch zone round the way to the planet: a quarter turn wide, as on flat ground. */
  crouch: { enter: rad(40), leave: rad(50) },
  /** A crouch needs the stick pushed this far. */
  crouchPush: 0.5,
  /** The stick let go, or turned this far from where a push began, is a new push. */
  newPush: rad(35),
  /** A roll out of a crouch needs this much of the stick to the side: about 25° off the way down. */
  rollSide: 0.42,
  /** In the air: full steering from this share of the stick to the side on, none under `slack`. */
  air: { full: 0.6, slack: 0.08 },
} as const;

/** One push of the stick, from the moment it leaves the middle or turns away from where it was. */
interface Push {
  /** Where it pointed when it began. */
  angle: number;
  /** It began toward the planet, so it may crouch: a stick held on through a flight does not. */
  isToward: boolean;
  isResting: boolean;
  isCrouching: boolean;
  /** The way round it took when the place it points to was right across the planet. */
  side: number;
}

const turnBetween = (a: number, b: number): number =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** Is `angle` inside a zone that is wider to leave than to enter? */
const isWithin = (
  angle: number,
  zone: { enter: number; leave: number },
  wasInside: boolean
): boolean => angle <= (wasInside ? zone.leave : zone.enter);

/** The stick as the body sees it: + right and + toward its feet, and how far it is pushed. */
interface Pushed extends Vec2 {
  strength: number;
  /** Angle from straight away from the planet, 0 … π. */
  fromAway: number;
}

function seenBy(body: SteeredBody, stick: Vec2): Pushed {
  const { x, y } = toBody(body.down, stick);
  const strength = Math.min(1, Math.hypot(x, y));
  return { x, y, strength, fromAway: Math.atan2(Math.abs(x), -y) };
}

/** Which way round to the place the stick points to: the shorter one, kept where both are as long. */
function wayRound(push: Push, body: SteeredBody, seen: Pushed): number {
  const isAcross = Math.PI - seen.fromAway < STICK_STEERING.rest.leave;
  if (isAcross && push.side !== 0) return push.side;
  const going = Math.sign(toBody(body.down, { x: body.vx, y: body.vy }).x);
  const isEven = Math.PI - seen.fromAway < STICK_STEERING.rest.enter;
  push.side = isEven ? going || body.facing : Math.sign(seen.x);
  return push.side;
}

/** On its feet: round to the place the stick points to, and there it stands. */
function onGround(push: Push, body: SteeredBody, seen: Pushed): Pick<PlayerInput, "moveX"> {
  push.isResting = isWithin(seen.fromAway, STICK_STEERING.rest, push.isResting);
  return { moveX: push.isResting ? 0 : wayRound(push, body, seen) * seen.strength };
}

/** In the air: to the side the stick is pushed, whichever way the body is turned by now. */
function inAir(push: Push, seen: Pushed): Pick<PlayerInput, "moveX"> {
  const { full, slack } = STICK_STEERING.air;
  push.isResting = false;
  push.side = 0;
  const share = seen.strength > 0 ? Math.abs(seen.x) / seen.strength : 0;
  const pull = Math.min(1, Math.max(0, (share - slack) / (full - slack)));
  return { moveX: Math.sign(seen.x) * pull * seen.strength };
}

/** Crouched: enough to the side starts a roll that way, as on flat ground. */
const crouched = ({ x }: Pushed): Pick<PlayerInput, "moveX"> => ({
  moveX: Math.abs(x) >= STICK_STEERING.rollSide ? x : 0,
});

/** A crouch roll goes on while the stick still points further its way. */
function keepsRolling(push: Push, body: SteeredBody, seen: Pushed): boolean {
  if (body.rollHoldButton !== "crouch" || !push.isCrouching) return false;
  const going = Math.sign(toBody(body.down, { x: body.vx, y: body.vy }).x);
  return seen.x * going > 0 && seen.fromAway > STICK_STEERING.rest.leave;
}

/** One step's push on the move control, whatever the device. */
interface Steer {
  stick: Vec2;
  /** Angle from straight toward the planet of a push that may crouch; Infinity: it may not. */
  toward: number;
  /** A single key, which can't be aimed finer: toward the planet it only crouches, never rolls. */
  isStraight: boolean;
}

/** A stick crouches when its push began toward the planet. */
const stickSteer = (push: Push, body: SteeredBody, stick: Vec2): Steer => ({
  stick,
  toward: push.isToward ? Math.PI - seenBy(body, stick).fromAway : Infinity,
  isStraight: false,
});

function translate(
  push: Push,
  body: SteeredBody,
  { input, by }: { input: PlayerInput; by: Steer }
) {
  const seen = seenBy(body, by.stick);
  const rolls = keepsRolling(push, body, seen);
  push.isCrouching =
    rolls ||
    (seen.strength >= STICK_STEERING.crouchPush &&
      isWithin(by.toward, STICK_STEERING.crouch, push.isCrouching));
  const crouch = push.isCrouching;
  const moveY = seen.y;
  if (rolls) return { ...input, crouch, moveY, moveX: Math.sign(seen.x) * seen.strength };
  if (!body.grounded) return { ...input, crouch, moveY, ...inAir(push, seen) };
  if (!crouch) return { ...input, crouch, moveY, ...onGround(push, body, seen) };
  return { ...input, crouch, moveY, ...(by.isStraight ? { moveX: 0 } : crouched(seen)) };
}

export interface StickSteering {
  /**
   * The players' inputs with left / right and crouch as the bodies understand them (their own right
   * = clockwise). Ask it on every sim step: a body turns on the way.
   */
  steer: (
    steering: PlanetSteering,
    inputs: PlayerInputs,
    /** `isRound`: the level has planets; on any other nothing is translated. */
    moment: { bodies: readonly SteeredBody[]; isRound: boolean }
  ) => PlayerInputs;
  /** The first inputs after a pause: a key pressed for the menu is no press in the game. */
  resume: (inputs: PlayerInputs) => void;
}

/**
 * Turns the move stick or the direction keys, a direction on the screen, into what a body on a
 * planet can do: run round to the place it points to and stand there, crouch when it is pushed
 * toward the planet, and steer to that side in the air. On a keyboard a fresh press of the key that points away from the planet
 * jumps. One rule for "down is this way", whatever side of a planet that is.
 */
export function createStickSteering(): StickSteering {
  const pushes = new Map<number, Push>();
  const keyboards = new Map<number, KeyMemory>();

  const pushOf = (slot: number, body: SteeredBody, stick: Vec2): Push => {
    const angle = Math.atan2(stick.y, stick.x);
    const held = pushes.get(slot);
    if (held && turnBetween(held.angle, angle) <= STICK_STEERING.newPush) return held;
    const toward = Math.PI - seenBy(body, stick).fromAway;
    const push: Push = {
      angle,
      isToward: toward <= STICK_STEERING.crouch.leave,
      isResting: held?.isResting ?? false,
      isCrouching: held?.isCrouching ?? false,
      side: 0,
    };
    pushes.set(slot, push);
    return push;
  };

  /** What a body does with a stick, or with keys that were read as one. */
  const follow = (
    input: PlayerInput,
    body: SteeredBody | undefined,
    { slot, stick, keys }: { slot: number; stick: Vec2; keys?: Omit<Steer, "stick"> }
  ): PlayerInput => {
    if (!body || (stick.x === 0 && stick.y === 0)) {
      pushes.delete(slot);
      return { ...input, moveX: 0, crouch: false };
    }
    const push = pushOf(slot, body, stick);
    const by = keys ? { stick, ...keys } : stickSteer(push, body, stick);
    return translate(push, body, { input, by });
  };

  return {
    steer: (steering, inputs, { bodies, isRound }) => {
      if (steering === "ground" || !isRound) {
        pushes.clear();
        keyboards.clear();
        return inputs;
      }
      return inputs.map((input, slot) => {
        const body = bodies.find((one) => one.slot === slot);
        if (input.stick) return follow(input, body, { slot, stick: input.stick });
        // No device to steer with: a computer, or nobody.
        if (!input.keys) return input;
        const memory = keyboards.get(slot) ?? meetKeys(input.keys);
        keyboards.set(slot, memory);
        const { stick, jump, toward } = readKeys(memory, input.keys, body);
        const isStraight = stick.x === 0 || stick.y === 0;
        return follow({ ...input, jump }, body, { slot, stick, keys: { toward, isStraight } });
      });
    },
    resume: (inputs) => {
      inputs.forEach(({ keys }, slot) => {
        const memory = keyboards.get(slot);
        if (memory && keys) keyboards.set(slot, resumeKeys(memory, keys));
      });
    },
  };
}
