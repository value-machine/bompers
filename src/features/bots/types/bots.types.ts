import type { Vec2 } from "@/shared/types/gameGeometry.types";

/** How well a bot plays, from its skill number (`botProfile`). Times in seconds. */
export interface BotProfile {
  /** How old the picture of its rivals is when it acts on it. */
  reactionSeconds: number;
  /** Time between two decisions about where to go. */
  decisionSeconds: number;
  /** Largest aim error either way, radians. */
  aimErrorRadians: number;
  /** Share of a rival's movement it leads its shots by, 0–1. */
  leadShare: number;
  /** Longest extra wait before it pulls the trigger again. */
  triggerGapSeconds: number;
  /** Chance that it jumps away from a rocket it has seen coming, 0–1. */
  dodgeChance: number;
}

/** One rival as the bot saw it at some moment. */
export interface SeenRival {
  slot: number;
  /** Centre of its hurt box, and its speed. */
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** What the bot saw at one moment. */
export interface Sighting {
  at: number;
  rivals: readonly SeenRival[];
}

/** The move a bot is carrying out until its next decision. */
export interface BotMove {
  /** Stick, −1 … 1. */
  moveX: number;
  /** Jump is held until this sim time (a full jump holds it to the top). */
  jumpUntil: number;
  /** The jump needs a fresh press: a button still down is let go first. */
  freshJump: boolean;
  /** A headbutt still to press, this way, from this sim time; null = none. */
  dive: { direction: Vec2; at: number } | null;
  /** It jumps off every wall it meets in the air (way-finding's `ClimbWay`). */
  climbs: "across" | "back" | null;
}

/** Where the bot is heading. `key` names the goal, so it can tell a new one from the same one. */
export interface BotGoal {
  key: string;
  at: Vec2;
  /** A pickup: passing through it is enough. False: a place to stand. */
  touch: boolean;
}

/**
 * Everything a bot remembers between two steps: plain values, so a round can be copied and
 * replayed. `botInput` never changes it; it returns the next one.
 */
export interface BotMemory {
  profile: BotProfile;
  /** Seeded random state (`nextRandom`). */
  rngState: number;
  /** Recent sightings, oldest first, reaching back a little past the reaction time. */
  sightings: readonly Sighting[];
  nextDecisionAt: number;
  move: BotMove;
  goal: BotGoal | null;
  /** Pickups it could not reach, and until when it leaves them alone. */
  givenUp: readonly { key: string; until: number }[];
  /** Its feet x at the last decision: a run that got nowhere meets something in the way. */
  lastX: number;
  /** Shortest way left to the goal so far (seconds), and when: no progress → a detour. */
  bestCost: number;
  bestCostAt: number;
  /** A random place it walks to for a while after getting nowhere. */
  detour: { at: Vec2; until: number } | null;
  /** Aim error and stand-off share (0 = near end of the weapon's range, 1 = far end) now. */
  aimError: number;
  standOff: number;
  nextMoodAt: number;
  /** It may press the trigger again from this sim time. */
  triggerAt: number;
  /** The last rocket it decided about (dodge or not), so it decides once per rocket. */
  judgedRocketId: number;
}
