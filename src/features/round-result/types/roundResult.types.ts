/** Someone who played the finished round. */
export interface RoundPlayer {
  slot: number;
  /** The input device in that slot (`inputSourceKey`): wins belong to it, not to the slot. */
  deviceKey: string;
}

/** How a round ended, as the match reports it. */
export interface RoundOutcome {
  /** Slots with the top result; several = a draw. */
  winners: readonly number[];
  players: readonly RoundPlayer[];
  /** Seconds survived by a player alone on a survival level; null on any other round. */
  soloSurvivalSeconds: number | null;
}

/** Wins since the game was opened, by device key. */
export type WinTally = Map<string, number>;

/** A solo survival time next to the best one on this browser. */
export interface SurvivalRecord {
  seconds: number;
  best: number;
  isNewBest: boolean;
}
