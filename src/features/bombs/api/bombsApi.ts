/** Public seam of the bombs feature: falling bombs in waves (sim) and their look (render). */
export type { Bomb, BombsState, BombWave, Detonation } from "@/features/bombs/types/bombs.types";
export {
  bombWave,
  createBombsState,
  dropIntervalFor,
  stepBombs,
  type StepBombsArgs,
} from "@/features/bombs/services/bombsSim";
export {
  createBombsView,
  syncBombsView,
  type BombsFrame,
  type BombsView,
} from "@/features/bombs/services/bombsRenderer";
