import { clockText } from "@/shared/utils/clockText";
import type { RoundOutcome, SurvivalRecord } from "@/features/round-result/types/roundResult.types";

/** The line under a solo survival time. */
export const bestText = ({ best, isNewBest }: SurvivalRecord): string =>
  isNewBest ? "New best!" : `Your best: ${clockText(best)}`;

/** The result's title: one winner, a draw between several, or time for a round alone. */
export function resultTitle({ winners, players }: RoundOutcome): string {
  if (players.length < 2 || winners.length === 0) return "Time!";
  const names = winners.map((slot) => `P${slot + 1}`);
  return names.length === 1 ? `${names[0]} wins!` : `Draw: ${names.join(" & ")}`;
}
