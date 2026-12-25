/** Public seam of the tie-duel feature: the one-heart duel that decides a tied versus round. */
export type { TieDuelState } from "@/features/tie-duel/types/tieDuel.types";
export {
  createTieDuel,
  duelWinners,
  isDuelDecided,
  isInDuel,
  noteDuelOuts,
  startNextBout,
} from "@/features/tie-duel/services/tieDuel";
