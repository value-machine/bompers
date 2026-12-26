import type { Vec2 } from "@/shared/types/gameGeometry.types";

/** Which of a swatch's shades a piece takes: its body, its light edge or its dark seam. */
export type SwatchTone = "fill" | "lip" | "seam";

/**
 * One small coloured shape lying on the ground: looks only, nobody collides with it. It goes when
 * any of its anchors has lost the ground under it.
 */
export interface DressingPiece {
  shape:
    | { type: "circle"; cx: number; cy: number; r: number }
    | { type: "polygon"; points: readonly Vec2[] };
  /** Catalog colour ID. */
  colorId: string;
  tone: SwatchTone;
  /** World points that must be solid for the piece to be there. */
  anchors: readonly Vec2[];
}

/** How a face on the ground looks at the world. */
export type FaceMood = "happy" | "sleepy" | "grumpy";

/** A face in the ground; `radius` is the circle it fills. */
export interface GroundFace extends Vec2 {
  radius: number;
  mood: FaceMood;
  /** Colour of the round plate it is on; left out = none, just the ground. */
  colorId?: string;
}

/** Everything a level draws on its ground. */
export interface LevelDressing {
  pieces: readonly DressingPiece[];
  faces: readonly GroundFace[];
}
