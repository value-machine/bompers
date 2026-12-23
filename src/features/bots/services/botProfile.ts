import type { BotProfile } from "@/features/bots/types/bots.types";

/** A beginner: late, loose and rarely dodging. */
const EASIEST: BotProfile = {
  reactionSeconds: 0.5,
  decisionSeconds: 0.22,
  aimErrorRadians: 0.35,
  leadShare: 0,
  triggerGapSeconds: 0.9,
  dodgeChance: 0.1,
};

/** About as good as a practised person: still a human reaction time, never a perfect aim. */
const HARDEST: BotProfile = {
  reactionSeconds: 0.18,
  decisionSeconds: 0.09,
  aimErrorRadians: 0.05,
  leadShare: 1,
  triggerGapSeconds: 0.1,
  dodgeChance: 0.8,
};

/** The profile for a skill from 0 (easiest) to 1 (hardest); outside that range it is clamped. */
export function botProfile(skill: number): BotProfile {
  const k = Math.min(1, Math.max(0, skill));
  const mix = (key: keyof BotProfile): number => EASIEST[key] + (HARDEST[key] - EASIEST[key]) * k;
  return {
    reactionSeconds: mix("reactionSeconds"),
    decisionSeconds: mix("decisionSeconds"),
    aimErrorRadians: mix("aimErrorRadians"),
    leadShare: mix("leadShare"),
    triggerGapSeconds: mix("triggerGapSeconds"),
    dodgeChance: mix("dodgeChance"),
  };
}
