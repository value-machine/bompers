/** Public seam of the match feature: the simulation entry (pages mount `components/GameView`). */
export {
  applyLevelSettings,
  createGameState,
  playersInPlay,
  stepGame,
  type CreateGameStateArgs,
  type GameState,
  type MatchRoundState,
} from "@/features/match/services/gameSim";
export {
  createGameRenderer,
  renderGame,
  type GameRenderer,
  type RenderFrame,
} from "@/features/match/services/gameRenderer";
export { createMatchSound, type MatchSound } from "@/features/match/services/matchSound";
export type { MatchSetup } from "@/features/match/hooks/useGameSession";
