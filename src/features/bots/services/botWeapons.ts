import type { GameTunables } from "@/shared/types/gameTunables.types";
import type { WeaponItemId } from "@/shared/types/weaponItems.types";

/** How a bot uses a weapon: the distances it fights at, and whether it holds the trigger. */
export interface WeaponUse {
  /** It stands somewhere between these distances from its rival, world units. */
  near: number;
  far: number;
  /** It pulls the trigger up to this distance. */
  reach: number;
  /** Speed of what it fires, for leading a shot; null = it hits at once or steers itself. */
  shotSpeed: number | null;
  /** Held like a hose, instead of one press per shot. */
  held: boolean;
}

/** Each weapon's own range, from its tunables; a new weapon is a compile error until listed. */
const WEAPON_USE: Readonly<Record<WeaponItemId, (tunables: GameTunables) => WeaponUse>> = {
  // Far enough that its own blast does not throw it back, near enough to hit something moving.
  "rocket-launcher": ({ combat }) => ({
    near: 140,
    far: 340,
    reach: 560,
    shotSpeed: combat.rocket.speed,
    held: false,
  }),
  // It needs room to turn, and its fuel ends the chase.
  "homing-launcher": ({ combat }) => ({
    near: 220,
    far: 420,
    reach: combat.homing.speed * combat.homing.fuelSeconds,
    shotSpeed: null,
    held: false,
  }),
  torch: ({ combat }) => sprayUse(combat.torch.length),
  "freeze-ray": ({ combat }) => sprayUse(combat.freezeRay.length),
};

/** A spray is short and runs out in seconds: get close, and hold fire until it reaches. */
const sprayUse = (length: number): WeaponUse => ({
  near: length * 0.25,
  far: length * 0.6,
  reach: length,
  shotSpeed: null,
  held: true,
});

/** Unarmed: a headbutt flies straight for `travelSeconds` and reaches a little past that. */
const headbuttUse = ({ dive }: GameTunables): WeaponUse => ({
  near: 0,
  far: 0,
  reach: dive.launchSpeed * dive.travelSeconds + dive.hitReach / 2,
  shotSpeed: dive.launchSpeed,
  held: false,
});

export const weaponUse = (tunables: GameTunables, itemId: WeaponItemId | null): WeaponUse =>
  itemId ? WEAPON_USE[itemId](tunables) : headbuttUse(tunables);
