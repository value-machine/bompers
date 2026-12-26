import type { PlayerInputs } from "@/shared/types/gameInput.types";
import type { LocalDown } from "@/shared/types/localDown.types";
import type { PlanetSteering } from "@/features/planet-steering/types/planetSteering.types";

/** A blob that can run now: its slot and which way is down for it. */
export interface SteeredBody {
  slot: number;
  down: LocalDown;
}

/** One held run: the side of the stick it started with, and whether it goes the other way round. */
interface HeldRun {
  side: number;
  isFlipped: boolean;
}

/** On the exact side of a planet neither way is right: the run goes along the ground there. */
const LEVEL_EDGE = 1e-3;

/** Does the blob stand head down, so its own right is the screen's left? */
const isHeadDown = (down: LocalDown): boolean => down.y < -LEVEL_EDGE;

export interface ScreenSteering {
  /** The players' inputs with left / right as the bodies understand them (their own right = clockwise). */
  steer: (
    steering: PlanetSteering,
    inputs: PlayerInputs,
    bodies: readonly SteeredBody[]
  ) => PlayerInputs;
}

/**
 * Translates left / right read from the screen into a body's own left / right. The screen is read
 * when a run starts or changes direction, and that answer holds until the stick is let go, so
 * running over a planet's side never turns a player around. Upright blobs need no translation.
 */
export function createScreenSteering(): ScreenSteering {
  const runs = new Map<number, HeldRun>();

  const runOf = (slot: number, side: number, down: LocalDown): HeldRun => {
    const held = runs.get(slot);
    if (held?.side === side) return held;
    const run = { side, isFlipped: isHeadDown(down) };
    runs.set(slot, run);
    return run;
  };

  return {
    steer: (steering, inputs, bodies) => {
      if (steering === "ground") {
        runs.clear();
        return inputs;
      }
      return inputs.map((input, slot) => {
        const side = Math.sign(input.moveX);
        const body = bodies.find((one) => one.slot === slot);
        // Let go, or waiting to come back: the next run reads the screen anew.
        if (side === 0 || !body) {
          runs.delete(slot);
          return input;
        }
        return runOf(slot, side, body.down).isFlipped ? { ...input, moveX: -input.moveX } : input;
      });
    },
  };
}
