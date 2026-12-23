/** Someone who played the finished round. */
export interface RoundPlayer {
  slot: number;
  /** Whom a win belongs to: a person's input device (`inputSourceKey`), or a computer's slot. */
  winsKey: string;
  isComputer: boolean;
}

/** How a round ended, as the match reports it. */
export interface RoundOutcome {
  /** Slots with the top result; several = a draw. */
  winners: readonly number[];
  players: readonly RoundPlayer[];
  /** Seconds survived by a player alone on a survival level; null on any other round. */
  soloSurvivalSeconds: number | null;
}

/** Wins since the game was opened, by `winsKey`. */
export type WinTally = Map<string, number>;

/** A solo survival time next to the best one on this browser. */
export interface SurvivalRecord {
  seconds: number;
  best: number;
  isNewBest: boolean;
}
