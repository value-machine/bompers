import type { CombatEvent } from "@/features/combat/api/combatApi";
import type { TieDuelState } from "@/features/tie-duel/types/tieDuel.types";

/**
 * The one-heart duel (owner, tie-duel D1): a versus round that ends level is decided between the
 * tied blobs. Whoever is knocked out, falls or respawns on purpose is out; the last one standing
 * wins. When the last ones go out together they fight another bout of the same duel (D3). Pure TS: match starts it, feeds it combat's events and ends the round on it.
 */
export const createTieDuel = (args: {
  slots: readonly number[];
  startedAt: number;
  afterSeq: number;
}): TieDuelState => ({ ...args, bouts: 1, boutAt: args.startedAt, outAt: new Map() });

/** Another bout for `slots`; what happened before it no longer counts. */
export function startNextBout(
  duel: TieDuelState,
  bout: { slots: readonly number[]; boutAt: number; afterSeq: number }
): void {
  Object.assign(duel, bout);
  duel.bouts += 1;
  duel.outAt.clear();
}

/** Marks the blobs these events knocked out, whatever the cause. Reading a log twice is harmless. */
export function noteDuelOuts(duel: TieDuelState, events: readonly CombatEvent[]): void {
  for (const event of events) {
    if (event.type !== "playerEliminated" || event.seq <= duel.afterSeq) continue;
    if (!duel.outAt.has(event.victimSlot)) duel.outAt.set(event.victimSlot, event.timeSeconds);
  }
}

/** Still fighting in the duel. */
export const isInDuel = (duel: TieDuelState, slot: number): boolean =>
  duel.slots.includes(slot) && !duel.outAt.has(slot);

const standing = (duel: TieDuelState): number[] =>
  duel.slots.filter((slot) => isInDuel(duel, slot));

/** One blob left, or none. */
export const isDuelDecided = (duel: TieDuelState): boolean => standing(duel).length <= 1;

/**
 * Who the duel ends on: the blobs still standing (several when its time ran out), or, with nobody
 * left, the ones that went out last in the same step. Several = nobody won:
 * another bout, or a draw when there is no time for one.
 */
export function duelWinners(duel: TieDuelState): number[] {
  const left = standing(duel);
  if (left.length > 0) return left;
  const last = Math.max(...duel.outAt.values());
  return duel.slots.filter((slot) => duel.outAt.get(slot) === last);
}
