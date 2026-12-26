import type { Vec2 } from "@/shared/types/gameGeometry.types";

/** Up a shaft from wall to wall (`across`), or up one wall, back to it each time (`back`). */
export type ClimbWay = "across" | "back";

/** One move a player could make: what the stick and buttons do from its start to its landing. */
export interface MovePlan {
  /** Stick during the move, −1 … 1. */
  moveX: number;
  /** Upward speed at the start (a jump); 0 = none. */
  jumpSpeed: number;
  /** Sideways speed set at the start (a wall jump); null = keep. */
  launchX: number | null;
  /** Seconds the jump is held; a shorter hold cuts the rise. */
  jumpHold: number;
  /** A headbutt: when it starts, seconds into the move, and its unit direction. */
  dive: { after: number; direction: Vec2 } | null;
  /** On the ground: seconds the stick is held before braking. */
  walkSeconds: number;
  /** Jumps off every wall it meets in the air; null = it does not. */
  climbs: ClimbWay | null;
  /** Crouches until it lands: no stream takes it. */
  sinks?: boolean;
}

/** A headbutt reset floating in the level. */
export interface ResetPoint extends Vec2 {
  /** Its place in the level's list of fixed pickups. */
  id: number;
}

export interface ForecastStart {
  x: number;
  y: number;
  /** Which way its feet point (a unit vector); left out = straight down. */
  down?: Vec2;
  /** Its speed as the body itself sees it: + right and + toward its feet. */
  vx: number;
  vy: number;
  grounded: boolean;
  /** Its headbutt is used up until it lands or touches a reset. */
  diveSpent?: boolean;
  /** A stream is carrying it. */
  carried?: boolean;
}

/** A move to weigh, and the extra seconds it must save to be worth it. */
export interface PlanChoice {
  plan: MovePlan;
  effort: number;
}

/** Where a blob stands: on the static terrain, or on a moving part (then in its rest pose). */
export interface Footing extends Vec2 {
  /** Index of the moving part, or −1 for static ground. */
  part: number;
}

export interface Forecast {
  /** Feet point where it comes to rest (or was, when the time ran out). */
  x: number;
  y: number;
  /** Which way its feet point there. */
  down: Vec2;
  /** It leaves the kill zone, goes down a drain, is crushed, or is still falling after the longest forecast. */
  lethal: boolean;
  /** Standing on where the move ends, a moving part would crush it: it has to go on in time. */
  crushedLater: boolean;
  /**
   * It came down on the last bit of ground, on the side it came from: a hair less and it misses.
   * Or it got past a drain so closely that the real move may not.
   */
  nearMiss: boolean;
  /** What it stands on at the end; null in the air. */
  footing: Footing | null;
  /** The headbutt reset it touched with a spent headbutt, and its state when it can use it. */
  reset: { id: number; state: ForecastStart } | null;
  /** The move ended in a stream that carries it on: the body's middle there. */
  ride: Vec2 | null;
  /** Seconds until it stands (walking: until it lets go of the stick). */
  seconds: number;
  /** Closest its body centre comes to `watch`, and when. */
  nearest: { distance: number; atSeconds: number };
  /** The world box its feet stayed in. */
  span: { minX: number; minY: number; maxX: number; maxY: number };
}
