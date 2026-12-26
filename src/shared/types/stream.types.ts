import type { Vec2 } from "@/shared/types/gameGeometry.types";

/**
 * A stream through the air that carries whoever and whatever is in it along its line
 * (LEVEL_FORMAT § 14, role `stream`).
 */
export interface Stream {
  /** The middle of the stream, in flow order: points close enough together to read as a curve. */
  points: readonly Vec2[];
  /** The last point flows on into the first. */
  closed: boolean;
  width: number;
  /** × the game's stream speed. */
  speed: number;
  /** Catalog colour. */
  colorId: string;
}

/** What a stream does at one place. */
export interface StreamPull {
  stream: Stream;
  /** Way of the flow, a unit vector. */
  dir: Vec2;
  /** From the place to the nearest point of the stream's middle. */
  toMiddle: Vec2;
  /** How firmly it holds: 1 in the middle, down to 0 at its edge. */
  grip: number;
}

/** A blob and the streams (planet-decor D8). A new object every step: copies of the blob share it. */
export interface StreamHold {
  /** How firmly a stream carries it now, 0 (not) – 1. */
  grip: number;
  /** Seconds since one last carried it. */
  outSeconds: number;
  /** Seconds something solid has held it still in one. */
  stalledSeconds: number;
  /** Seconds left after a jump out in which none takes it back. */
  releaseSeconds: number;
  /** Times it got in (render, sound). */
  catchCount: number;
}
