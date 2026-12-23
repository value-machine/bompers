/** Public seam of the round-result feature: the result screen, wins and the next level. */
export { RoundResult } from "@/features/round-result/components/RoundResult";
export {
  useRoundResult,
  type LevelChoice,
  type RoundResultLink,
} from "@/features/round-result/hooks/useRoundResult";
export { createWinTally } from "@/features/round-result/services/winTally";
export type { RoundOutcome, WinTally } from "@/features/round-result/types/roundResult.types";
