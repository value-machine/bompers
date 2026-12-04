import type { CombatEvent } from "@/features/combat/api/combatApi";
import type { SurvivalState } from "@/features/survival/types/survival.types";

/**
 * The survival round rule (bomb-survival-level D4): every player has `lives` lives; each
 * elimination of any cause costs one (D13), at 0 the player is out for the round; the score is
 * seconds survived; the round ends when at most one joined player is left standing (a solo test
 * round ends when its only player is out). Pure TS; match wires it into its rules step.
 */
export function createSurvivalState(maxPlayers: number, lives: number): SurvivalState {
  return {
    livesLeft: Array.from({ length: maxPlayers }, () => lives),
    out: new Set(),
    survivedSeconds: Array.from({ length: maxPlayers }, () => 0),
    lastSeq: 0,
  };
}

/** Each elimination not counted yet (by `seq`) costs its victim a life; at 0 the victim is out. */
export function spendLives(state: SurvivalState, events: readonly CombatEvent[]): void {
  for (const event of events) {
    if (event.seq <= state.lastSeq) continue;
    state.lastSeq = event.seq;
    if (event.type !== "playerEliminated") continue;
    const slot = event.victimSlot;
    const left = Math.max(0, (state.livesLeft[slot] ?? 0) - 1);
    state.livesLeft[slot] = left;
    if (left === 0) state.out.add(slot);
  }
}

/** False once the slot is out for the round: it never respawns. */
export const canRespawn = (state: SurvivalState, slot: number): boolean => !state.out.has(slot);

/**
 * A player joining a running round gets the fewest lives any standing player has, so a fresh
 * joiner never outlasts worn-down players on spare lives (D14). With nobody standing it keeps
 * the full count.
 */
export function joinSurvivor(
  state: SurvivalState,
  slot: number,
  standingSlots: readonly number[]
): void {
  const others = standingSlots.filter((other) => other !== slot && !state.out.has(other));
  if (others.length === 0) return;
  const fewest = Math.min(...others.map((other) => state.livesLeft[other] ?? 0));
  state.livesLeft[slot] = Math.min(state.livesLeft[slot] ?? fewest, fewest);
}

/** Adds `dt` to every joined slot that is not out. */
export function countSurvived(
  state: SurvivalState,
  joinedSlots: readonly number[],
  dt: number
): void {
  for (const slot of joinedSlots) {
    if (state.out.has(slot)) continue;
    state.survivedSeconds[slot] = (state.survivedSeconds[slot] ?? 0) + dt;
  }
}

/** Whole seconds survived by slot, for the HUD score. */
export const survivedScores = (state: SurvivalState): number[] =>
  state.survivedSeconds.map((seconds) => Math.floor(seconds));

const standing = (state: SurvivalState, joinedSlots: readonly number[]): number[] =>
  joinedSlots.filter((slot) => !state.out.has(slot));

/** Lives left between the joined players still standing (the music's "end is near" reading). */
export const standingLives = (state: SurvivalState, joinedSlots: readonly number[]): number =>
  standing(state, joinedSlots).reduce((sum, slot) => sum + (state.livesLeft[slot] ?? 0), 0);

/** The round is over: with two or more joined, at most one stands; solo, the only player is out. */
export function isLastStanding(state: SurvivalState, joinedSlots: readonly number[]): boolean {
  if (joinedSlots.length === 0) return false;
  const left = standing(state, joinedSlots).length;
  return joinedSlots.length === 1 ? left === 0 : left <= 1;
}

/**
 * The winners: the slot still standing; when nobody stands (the last ones went out in the same
 * step, or a solo round), the slots that survived longest (several = a draw).
 */
export function survivalWinners(state: SurvivalState, joinedSlots: readonly number[]): number[] {
  const left = standing(state, joinedSlots);
  if (left.length > 0) return left.sort((a, b) => a - b);
  if (joinedSlots.length === 0) return [];
  const best = Math.max(...joinedSlots.map((slot) => state.survivedSeconds[slot] ?? 0));
  return joinedSlots
    .filter((slot) => (state.survivedSeconds[slot] ?? 0) === best)
    .sort((a, b) => a - b);
}
