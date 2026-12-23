import type { PlayerInput, PlayerInputs } from "@/shared/types/gameInput.types";
import {
  botInput,
  createBotMemory,
  type BotMemory,
  type BotView,
} from "@/features/bots/api/botsApi";

/** The slots computers play in a match, and how well (0–1). */
export interface ComputerSetup {
  slots: readonly number[];
  skill: number;
}

/**
 * The computer players of one round (lobby-computers D9). They have no input device, so whatever
 * listens to people (the pause menu, key bubbles, the result's choices and its restart press)
 * never hears them: only the sim gets their input, through this.
 */
export interface ComputerPlayers {
  /** Everyone's inputs for the next sim step: the people's, with the computers' filled in. */
  join: (view: BotView, people: PlayerInputs) => PlayerInputs;
}

/** Fresh computers for a round; the same seed plays the same way against the same people. */
export function createComputerPlayers(
  { slots, skill }: ComputerSetup,
  roundSeed: number
): ComputerPlayers {
  const memories = new Map<number, BotMemory>(
    slots.map((slot) => [slot, createBotMemory({ skill, seed: roundSeed + slot })])
  );
  return {
    join: (view, people) => {
      if (memories.size === 0) return people;
      const inputs: PlayerInput[] = [...people];
      for (const [slot, memory] of memories) {
        const turn = botInput(view, slot, memory);
        memories.set(slot, turn.memory);
        inputs[slot] = turn.input;
      }
      return inputs;
    },
  };
}
