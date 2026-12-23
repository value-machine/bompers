import type { PlayerInput } from "@/shared/types/gameInput.types";
import type { ControlLabels } from "@/shared/utils/gameInputLabels";
import type { HeldWeapon } from "@/features/combat/api/combatApi";
import type { DiveMotion } from "@/features/dive/api/diveApi";
import { isRolling, type PlayerState } from "@/features/player/api/playerApi";
import type { MoveId } from "@/features/move-hints/types/moveHints.types";

/** What the lessons read about one blob this frame. Facts only; nothing here changes the sim. */
export interface LearnerView {
  player: PlayerState;
  input: PlayerInput | undefined;
  weapon: HeldWeapon | null;
  /** The blob jumped this round on a press of its own, not one still held from a menu. */
  jumped: boolean;
  /** What started the dive the blob is in, or null outside a dive. */
  diving: DiveMotion["trigger"] | null;
  burning: boolean;
  /** Seconds since a hit crouching helps against took health; Infinity = none, or a later hit it does not help against. */
  sinceHurt: number;
  /** The blob's own blast threw it up since the last look. */
  rocketJumped: boolean;
}

export interface MoveLesson {
  move: MoveId;
  words: string;
  keys: (labels: ControlLabels) => readonly string[];
  /** The move makes sense right now, so its bubble is true and worth reading. */
  useful: (view: LearnerView) => boolean;
  /** The blob does the move, or has done it this round. */
  done: (view: LearnerView) => boolean;
  /** Seconds the bubble stays after the useful moment, for moments too short to read in. */
  lingerSeconds?: number;
  /** The bubble stops after this many seconds on screen in total, done or not. */
  maxSeconds?: number;
}

/** Special moves stop asking after this long; the basics stay until done (teaching-bubbles D5). */
const SPECIAL_MAX_SECONDS = 8;
/** A bubble stays this long after its moment: a wall slide or a hop would else flick it on and off. */
const LINGER_SECONDS = 1.2;
/** A hit this recent still makes "crouch, less damage" worth reading: the blob is upright again by then. */
const HURT_SECONDS = 3;

const pushesIntoWall = ({ player, input }: LearnerView): boolean =>
  !player.grounded && player.wallDir !== 0 && Math.sign(input?.moveX ?? 0) === player.wallDir;

const isRunning = ({ player, input }: LearnerView): boolean => {
  const direction = Math.sign(input?.moveX ?? 0);
  return player.grounded && direction !== 0 && !isRolling(player) && player.vx * direction > 0;
};

/**
 * The lessons in the order they are asked for: the first one that is not learned yet and useful
 * now gets the blob's one bubble. The wall comes first because it is only there for a moment; the
 * basics follow in the order of the owner's pick; crouch and rocket jump wait
 * for the basics the blob can do at that moment (an armed one has no headbutt to practise).
 */
export const MOVE_LESSONS: readonly MoveLesson[] = [
  {
    move: "wallJump",
    words: "jump off the wall",
    keys: (labels) => labels.jump,
    useful: (view) => pushesIntoWall(view) && view.diving === null,
    done: ({ player }) => player.wallJumpCount > 0,
    lingerSeconds: LINGER_SECONDS,
    maxSeconds: SPECIAL_MAX_SECONDS,
  },
  {
    move: "run",
    words: "run",
    keys: (labels) => labels.run,
    useful: () => true,
    done: isRunning,
  },
  {
    move: "jump",
    words: "jump",
    keys: (labels) => labels.jump,
    useful: () => true,
    done: ({ jumped }) => jumped,
  },
  {
    move: "airJump",
    words: "again in the air",
    keys: (labels) => labels.jump,
    useful: () => true,
    done: ({ diving }) => diving === "jump",
  },
  {
    move: "headbutt",
    words: "headbutt",
    keys: (labels) => labels.fire,
    // With a weapon in hand the same button shoots.
    useful: ({ weapon }) => weapon === null,
    done: ({ diving }) => diving === "fire",
  },
  {
    move: "crouch",
    words: "crouch, less damage",
    keys: (labels) => labels.crouch,
    useful: ({ player, burning, sinceHurt }) =>
      player.grounded && !isRolling(player) && (burning || sinceHurt < HURT_SECONDS),
    done: ({ player }) => player.crouchCount > 0,
    lingerSeconds: LINGER_SECONDS,
    maxSeconds: SPECIAL_MAX_SECONDS,
  },
  {
    move: "rocketJump",
    words: "rocket jump",
    keys: (labels) => [...labels.aimDown, ...labels.fire],
    useful: ({ weapon }) => weapon?.itemId === "rocket-launcher" && weapon.ammo > 0,
    done: ({ rocketJumped }) => rocketJumped,
    maxSeconds: SPECIAL_MAX_SECONDS,
  },
];
