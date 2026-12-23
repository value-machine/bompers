import type { RoundOutcome, WinTally } from "@/features/round-result/types/roundResult.types";

/** An empty count. The page keeps it, so it lasts until the game is closed (round-flow D2). */
export const createWinTally = (): WinTally => new Map();

/**
 * Counts a round: its only winner gets a win. A draw gives nobody one, and a round alone does
 * not count (round-flow D3, D4).
 */
export function countWin(tally: WinTally, { winners, players }: RoundOutcome): void {
  if (players.length < 2 || winners.length !== 1) return;
  const winner = players.find((player) => player.slot === winners[0]);
  if (winner) tally.set(winner.winsKey, (tally.get(winner.winsKey) ?? 0) + 1);
}

/** Wins so far of the round's players, in slot order; empty for a round alone. */
export const winsOf = (
  tally: WinTally,
  { players }: RoundOutcome
): { slot: number; isComputer: boolean; wins: number }[] =>
  players.length < 2
    ? []
    : [...players]
        .sort((a, b) => a.slot - b.slot)
        .map(({ slot, winsKey, isComputer }) => ({
          slot,
          isComputer,
          wins: tally.get(winsKey) ?? 0,
        }));
