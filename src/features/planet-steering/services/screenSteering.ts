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
  /** Since when the stick is let go or slightly on the other side; null while it is held. */
  slackSince: number | null;
}

/** This far to the other side is a turn at once (a key always is); less may be a wobble. */
const FIRM_TURN = 0.5;
/** A stick let go, or slightly on the other side, for this long has ended its run (seconds). */
const SLACK_SECONDS = 0.08;

/** On the exact side of a planet neither way is right: the run goes along the ground there. */
const LEVEL_EDGE = 1e-3;

/** Does the blob stand head down, so its own right is the screen's left? */
const isHeadDown = (down: LocalDown): boolean => down.y < -LEVEL_EDGE;

export interface ScreenSteering {
  /** The players' inputs with left / right as the bodies understand them (their own right = clockwise). */
  steer: (
    steering: PlanetSteering,
    inputs: PlayerInputs,
    moment: { bodies: readonly SteeredBody[]; seconds: number }
  ) => PlayerInputs;
}

/**
 * Translates left / right read from the screen into a body's own left / right. The screen is read
 * when a run starts or changes direction, and that answer holds until the stick is let go, so
 * running over a planet's side, or jumping to the next planet, never turns a player around. A
 * wobble of the stick does not end a run. Upright blobs need no translation.
 */
export function createScreenSteering(): ScreenSteering {
  const runs = new Map<number, HeldRun>();

  /** The run this slot is on; null when there is none and the stick is at rest. */
  const runOf = (slot: number, moveX: number, at: { down: LocalDown; seconds: number }) => {
    const side = Math.sign(moveX);
    const held = runs.get(slot);
    if (held?.side === side) {
      held.slackSince = null;
      return held;
    }
    if (held && Math.abs(moveX) < FIRM_TURN) {
      held.slackSince ??= at.seconds;
      if (at.seconds - held.slackSince < SLACK_SECONDS) return held;
    }
    runs.delete(slot);
    if (side === 0) return null;
    const run: HeldRun = { side, isFlipped: isHeadDown(at.down), slackSince: null };
    runs.set(slot, run);
    return run;
  };

  return {
    steer: (steering, inputs, { bodies, seconds }) => {
      if (steering === "ground") {
        runs.clear();
        return inputs;
      }
      return inputs.map((input, slot) => {
        const body = bodies.find((one) => one.slot === slot);
        // Waiting to come back: the next run reads the screen anew.
        if (!body) {
          runs.delete(slot);
          return input;
        }
        const run = runOf(slot, input.moveX, { down: body.down, seconds });
        return run?.isFlipped && input.moveX !== 0 ? { ...input, moveX: -input.moveX } : input;
      });
    },
  };
}
