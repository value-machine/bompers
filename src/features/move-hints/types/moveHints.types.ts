/** The moves a bubble can ask for. */
export type MoveId = "wallJump" | "run" | "jump" | "airJump" | "headbutt" | "crouch" | "rocketJump";

/** One bubble to show this frame: the move a player should try, with their own keys. */
export interface MoveHint {
  playerId: string;
  slot: number;
  move: MoveId;
  /** Key caps, left to right. */
  keys: readonly string[];
  /** What the keys do, after the caps. */
  words: string;
}
