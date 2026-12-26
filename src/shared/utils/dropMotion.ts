import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import type { LocalDown } from "@/shared/types/localDown.types";
import { downAt } from "@/shared/utils/localDown";

/**
 * Motion every sim body that drops shares: capped gravity, and the deterministic drop timer (no
 * randomness in the sim, combat D6). Used by the sky drops (point orbs, weapon crates), the
 * player controller and the falling bombs (extracted at the third copy, code-style F2;
 * bomb-survival-level A1).
 */
export interface DropSchedule {
  intervalSeconds: number;
  /** No new drop while this many are in the arena. */
  maxActive: number;
}

export interface DropTimerArgs {
  schedule: DropSchedule;
  /** How many of this kind are in the arena now. */
  active: number;
  dt: number;
}

/**
 * Counts a drop timer down one step. When it runs out it restarts at `intervalSeconds`, and a
 * drop is due if fewer than `maxActive` are in the arena.
 */
export function tickDropTimer(timer: number, args: DropTimerArgs): { timer: number; due: boolean } {
  const next = timer - args.dt;
  if (next > 0) return { timer: next, due: false };
  return { timer: args.schedule.intervalSeconds, due: args.active < args.schedule.maxActive };
}

/** Fall speed after one step of `world.gravity`, capped at the world's max fall speed. */
export const fallSpeed = (
  vy: number,
  world: Pick<GameTunables["world"], "gravity" | "maxFallSpeed">,
  dt: number
): number => Math.min(world.maxFallSpeed, vy + world.gravity * dt);

/** One step of a plain fall: which way is down there, the new speed that way and the move. */
export interface FallStep {
  down: LocalDown;
  /** Fall speed toward `down`, units / s. */
  speed: number;
  move: Vec2;
}

/**
 * The one way a drop falls (crates, orbs, bombs): straight toward the down of the place it is at,
 * on a speed that only ever points there. It keeps no sideways speed, so around planets it always
 * comes down on one and never circles between them (planet-gravity).
 */
export function fallStep(at: Vec2, speed: number, step: FallWorld): FallStep {
  const down = step.down ?? downAt(step.world, at);
  const { maxFallSpeed } = step.world;
  const next = fallSpeed(speed, { gravity: down.strength, maxFallSpeed }, step.dt);
  const distance = next * step.dt;
  return { down, speed: next, move: { x: down.x * distance, y: down.y * distance } };
}

interface FallWorld {
  world: GameTunables["world"];
  dt: number;
  /** A fixed way down (an orb falls straight onto its point); left out = asked at the place. */
  down?: LocalDown;
}
