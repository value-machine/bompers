/** Public seam of the survival feature: the survival round rule (lives, out, time survived). */
export type { SurvivalState } from "@/features/survival/types/survival.types";
export {
  canRespawn,
  countSurvived,
  createSurvivalState,
  isLastStanding,
  joinSurvivor,
  spendLives,
  standingLives,
  survivalWinners,
  survivedScores,
} from "@/features/survival/services/survivalRound";
