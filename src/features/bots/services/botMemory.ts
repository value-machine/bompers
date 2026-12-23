import type { Vec2 } from "@/shared/types/gameGeometry.types";
import { hashSeed, nextRandom } from "@/shared/utils/seededRandom";
import type { ForecastStart, PlanChoice } from "@/features/way-finding/api/wayFindingApi";
import { botProfile } from "@/features/bots/services/botProfile";
import type { BotGoal, BotMove, BotProfile, Sighting } from "@/features/bots/types/bots.types";

/** A move being chosen, a few forecasts per step (`think`). */
export interface BotThought {
  /** Sim time at which it will have chosen, and its body then: every choice is weighed from there. */
  at: number;
  start: ForecastStart;
  heading: BotGoal;
  choices: readonly PlanChoice[];
  /** How many are weighed, and the best so far. */
  weighed: number;
  best: { index: number; cost: number };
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
  thought: BotThought | null;
  goal: BotGoal | null;
  /** Pickups it could not reach, and until when it leaves them alone. */
  givenUp: readonly { key: string; until: number }[];
  /** Its feet at the last decision: a run that got nowhere meets something in the way. */
  lastAt: Vec2 | null;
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

export const RESTING: BotMove = {
  moveX: 0,
  jumpUntil: 0,
  freshJump: false,
  dive: null,
  climbs: null,
};

/** A fresh memory: `skill` 0 (easiest) … 1 (hardest); the same seed plays the same way. */
export function createBotMemory({ skill, seed }: { skill: number; seed: number }): BotMemory {
  const profile = botProfile(skill);
  const start = nextRandom(hashSeed(`bot:${seed}`));
  return {
    profile,
    rngState: start.state,
    sightings: [],
    nextDecisionAt: start.value * profile.decisionSeconds,
    move: RESTING,
    thought: null,
    goal: null,
    givenUp: [],
    lastAt: null,
    bestCost: Infinity,
    bestCostAt: 0,
    detour: null,
    aimError: 0,
    standOff: 0.5,
    nextMoodAt: 0,
    triggerAt: 0,
    judgedRocketId: 0,
  };
}
