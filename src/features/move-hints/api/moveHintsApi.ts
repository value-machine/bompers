/** Public seam of the move-hints feature: the coach (which move to ask for) and its bubbles. */
export type { MoveHint, MoveId } from "@/features/move-hints/types/moveHints.types";
export {
  createMoveCoach,
  type CoachFrame,
  type CoachMemory,
  type CoachWorld,
  type MoveCoach,
} from "@/features/move-hints/services/moveCoach";
export {
  createMoveHintsView,
  syncMoveHintsView,
  type MoveHintsFrame,
  type MoveHintsView,
} from "@/features/move-hints/services/keyBubbleRenderer";
