/**
 * The survival round rule's state (bomb-survival-level D4, D10, D13, D14): lives per slot, who
 * is out for the round, and how long each slot has survived.
 */
export interface SurvivalState {
  /** Lives left by slot; a slot that has not joined keeps the full count until it joins. */
  livesLeft: number[];
  /** Slots whose lives are spent: out for the rest of the round. */
  out: Set<number>;
  /** Seconds each slot has been in the round and not out (fractional: the ranking SSOT). */
  survivedSeconds: number[];
  /** Highest combat event `seq` already counted. */
  lastSeq: number;
}
