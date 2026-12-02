import type { GameState } from "@/features/match/api/matchApi";
import type { WeaponItemId } from "@/shared/types/weaponItems.types";
import type { DirectorCamera } from "@/features/director/types/director.types";

/**
 * Small staging and camera tools the trailer shots share. Staging only sets where a blob
 * starts and what it holds (as a crate pickup would); the game's systems run unchanged.
 */

const playerOf = (state: GameState, slot: number) => {
  const player = state.players.find((p) => p.slot === slot);
  if (!player) throw new Error(`No player in slot ${slot}`);
  return player;
};

/** Puts a blob at rest at `x, y` (y = its spawn height above the floor), facing `facing`. */
export function placeBlob(
  state: GameState,
  { slot, x, y, facing = 1 }: { slot: number; x: number; y: number; facing?: 1 | -1 }
): void {
  const player = playerOf(state, slot);
  Object.assign(player, { x, y, vx: 0, vy: 0, facing });
}

/** Hands a blob a weapon with a full load (as from a crate). */
export function armBlob(state: GameState, slot: number, itemId: WeaponItemId, ammo = 99): void {
  const fighter = state.combat.fighters.get(playerOf(state, slot).id);
  if (fighter) fighter.weapon = { itemId, ammo };
}

/** Sets a blob's hearts (a knockout shot starts its victim on its last heart). */
export function setHearts(state: GameState, slot: number, health: number): void {
  const fighter = state.combat.fighters.get(playerOf(state, slot).id);
  if (fighter) fighter.health = health;
}

/** Ends every blob's spawn protection (no blinking ring in a staged shot). */
export function endSpawnGuard(state: GameState): void {
  for (const fighter of state.combat.fighters.values()) fighter.invulnerableUntil = 0;
}

/** True while `t` is inside [from, to). */
export const during = (t: number, from: number, to: number): boolean => t >= from && t < to;

/** 0 → 1 smoothly over [from, to]. */
export function ramp(t: number, from: number, to: number): number {
  const k = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return k * k * (3 - 2 * k);
}

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

/** A camera between two, `k` 0 → 1. */
export const blendCamera = (a: DirectorCamera, b: DirectorCamera, k: number): DirectorCamera => ({
  x: mix(a.x, b.x, k),
  y: mix(a.y, b.y, k),
  zoom: mix(a.zoom, b.zoom, k),
  roll: mix(a.roll ?? 0, b.roll ?? 0, k),
});

/** Where a blob is now (the camera's follow target). */
export function blobAt(state: GameState, slot: number): { x: number; y: number } {
  const player = playerOf(state, slot);
  return { x: player.x, y: player.y };
}
