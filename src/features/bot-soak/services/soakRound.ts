import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import type { PlayerInputs } from "@/shared/types/gameInput.types";
import { botInput, createBotMemory, type BotMemory } from "@/features/bots/api/botsApi";
import type { LevelDefinition } from "@/features/level/api/levelApi";
import { createGameState, stepGame, type GameState } from "@/features/match/api/matchApi";
import { createRoundRecorder } from "@/features/bot-soak/services/roundRecorder";
import { createStuckWatch, findNotFinite } from "@/features/bot-soak/services/troubleWatch";
import type { RoundProblem, RoundResult } from "@/features/bot-soak/types/botSoak.types";

/** One bot round to play, without a screen. */
export interface SoakRoundArgs {
  level: LevelDefinition;
  seed: number;
  /** Bots in the round, 2–4. */
  bots: number;
  /** Their skill, 0–1. */
  skill: number;
  /** Ends the round early (tests); the level's own length by default. */
  maxSeconds?: number;
}

/** A survival round has no clock; after this long it is cut off and reported. */
const SURVIVAL_CAP_SECONDS = 600;

function nextInputs(state: GameState, memories: BotMemory[]): PlayerInputs {
  return memories.map((memory, slot) => {
    const turn = botInput(state, slot, memory);
    memories[slot] = turn.memory;
    return turn.input;
  });
}

const pointsOf = (state: GameState, tallies: { credited: number; uncredited: number }) => {
  const { scoring } = state.tunables.match;
  // Survival scores seconds survived: neither orbs nor knockouts give points.
  if (state.survival) return { orbs: 0, points: { orbs: 0, knockouts: 0, penalties: 0 } };
  const orbs = Object.values(state.collectibles.orbCounts).reduce((sum, n) => sum + n, 0);
  return {
    orbs,
    points: {
      orbs: orbs * scoring.orb,
      knockouts: tallies.credited * scoring.kill,
      penalties: tallies.uncredited * scoring.fallPenalty,
    },
  };
};

const duelOf = ({ round, timeSeconds }: GameState): RoundResult["duel"] =>
  round.duel && {
    seconds: (round.endedAt ?? timeSeconds) - round.duel.startedAt,
    duelists: round.duel.slots.length,
    winners: round.winners.length,
  };

const messageOf = (error: unknown): string =>
  error instanceof Error
    ? (error.stack ?? error.message).split("\n").slice(0, 3).join(" ")
    : String(error);

/**
 * Plays one round with a bot in every slot, through the same inputs and `stepGame` a real match
 * uses, on the default tunables. The same arguments always play the same round.
 */
export function playSoakRound(args: SoakRoundArgs): RoundResult {
  const state = createGameState({
    level: args.level,
    tunables: DEFAULT_GAME_TUNABLES,
    // Each soak round gets its own bombs, like each real round.
    roundSeed: args.seed,
  });
  const dt = 1 / state.tunables.sim.stepHz;
  const memories = Array.from({ length: args.bots }, (_, slot) =>
    createBotMemory({ skill: args.skill, seed: args.seed * 10 + slot })
  );
  const recorder = createRoundRecorder();
  const watchStuck = createStuckWatch();
  const problems: RoundProblem[] = [];
  const cap = args.maxSeconds ?? (state.survival ? SURVIVAL_CAP_SECONDS : Infinity);

  /** One step; false when the round cannot go on. */
  const advance = (): boolean => {
    try {
      recorder.beforeStep(state);
      const inputs = nextInputs(state, memories);
      stepGame(state, inputs, dt);
      recorder.afterStep(state);
      problems.push(...watchStuck(state, inputs, dt));
    } catch (error) {
      const detail = messageOf(error);
      problems.push({ kind: "error", atSeconds: state.timeSeconds, slot: null, detail });
      return false;
    }
    const broken = findNotFinite(state);
    if (broken) problems.push(broken);
    return !broken;
  };

  while (state.round.phase === "playing" && state.timeSeconds < cap && advance());
  const reachedCap = state.round.phase === "playing" && state.timeSeconds >= cap;
  if (reachedCap && args.maxSeconds === undefined) {
    problems.push({
      kind: "unfinished",
      atSeconds: state.timeSeconds,
      slot: null,
      detail: "time cap",
    });
  }
  const { attacks, pickups, alone } = recorder.tallies;
  return {
    levelId: args.level.meta.levelId,
    survival: state.survival !== null,
    seed: args.seed,
    seconds: state.timeSeconds,
    scores: state.rules.scores.slice(0, args.bots),
    attacks,
    pickups,
    ...pointsOf(state, recorder.tallies),
    alone,
    duel: duelOf(state),
    problems,
  };
}
