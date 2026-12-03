import type { GameTunables } from "@/shared/types/gameTunables.types";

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
