import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { SprayWeaponItemId, WeaponItemId } from "@/shared/types/weaponItems.types";
import type { BeamClash } from "@/shared/types/beamClash.types";

/**
 * Combat slice of the game state (GDD § 3): per-player fighter state keyed by player `id`,
 * rockets in flight, and the sim event log other systems read (sound, match
 * rules, render). Pure data; the combat sim mutates it in place.
 */

/** A held weapon: the rocket launcher or the homing launcher (`WeaponItemId`). */
export interface HeldWeapon {
  itemId: WeaponItemId;
  ammo: number;
}

/** What flies: a straight rocket, or a homing missile that steers toward its target. */
export type RocketKind = "rocket" | "homing";

export interface FighterState {
  playerId: string;
  slot: number;
  /** Health chunks left (0 = eliminated, waiting for the step-4 respawn). */
  health: number;
  eliminated: boolean;
  /** Sim time (s) until which the player takes no damage (spawn protection; set by match rules). */
  invulnerableUntil: number;
  weapon: HeldWeapon | null;
  /** Fire held on the previous step (edge detection: one action per press). */
  prevFire: boolean;
  /** Seconds until the next shot is allowed. */
  attackCooldown: number;
  /** A spray weapon (the torch) sprayed on the previous step (start edge for its sound). */
  spraying: boolean;
  /**
   * Speed (units / s) a spray's recoil may still add before the feet touch the ground again
   * (spray-recoil D2, `combat.sprayRecoil.airBudget`; refilled while grounded).
   */
  sprayRecoilLeft: number;
  /**
   * The other player who last took health off this one or had it frozen, and when (sim seconds;
   * a freeze lasts until the block ends), for elimination credit.
   */
  lastHitBySlot: number | null;
  lastHitAt: number;
}

export interface RocketState {
  id: number;
  kind: RocketKind;
  /** Homing only: the player id locked at launch (null = no target, flies straight). */
  targetId: string | null;
  ownerSlot: number;
  ownerId: string;
  x: number;
  y: number;
  /** Unit flight direction (y down). */
  dirX: number;
  dirY: number;
  /** Seconds in flight. */
  age: number;
}

/** What dealt a hit. The dive lap owns "dive"; new attacks add their source here. */
/** `kart`: a kart ran into the blob at speed (kart lap K7; a contact hit like a headbutt). */
/** `bomb`: a falling bomb's blast, which has no owner (bomb-survival-level). */
export type HitSource = "rocket" | "dive" | "fire" | "kart" | "bomb";
/** `crush`: squeezed between a moving part and terrain (LEVEL_FORMAT § 11, moving-parts D13). */
/** `self`: the player held the respawn button (owner, never-stuck), scored like a fall. */
export type EliminationCause = HitSource | "out-of-bounds" | "crush" | "self";

/** Which way a crush squeezed the victim: the unit normal out of the part, and which part. */
export interface CrushSqueeze {
  nx: number;
  ny: number;
  /** Index in the arena's moving parts (the goo on the part rides with it). */
  mover: number;
}
/** Damage table row a hit uses (`combat.hitDamage`): body contact, explosion or burning down. */
export type HitKind = "contact" | "blast" | "burn";
/** Where on the victim a hit lands, relative to the victim's facing. */
export type HitZone = "front" | "back";

/** One hit for `applyHit`. Knockback / impulse stays with the attack; this is damage only. */
export interface Hit {
  victimSlot: number;
  /** null for environment damage. */
  attackerSlot: number | null;
  kind: HitKind;
  source: HitSource;
  /** World point where the hit landed (for effects). */
  contactPoint: Vec2;
  /** Direction the hit travels, from the attacker / blast into the victim (need not be unit). */
  direction: Vec2;
  /** Crouching does not reduce the damage (a bomb from the sky). A `burn` hit never is reduced. */
  ignoresCrouch?: true;
}

/** Sim events. The sound lap maps `type` (and the material IDs) to sounds; match rules read hits / eliminations. */
export type CombatEventBody =
  | {
      type: "playerHit";
      victimSlot: number;
      byPlayerSlot: number | null;
      source: HitSource;
      kind: HitKind;
      zone: HitZone;
      /** Chunks removed (0 = a configured bounce-only hit), bonus damage included. */
      damage: number;
      /** Set when the hit took `bonusDamage` (a shattered ice block): reads as a hard hit. */
      bonus?: true;
      /** Set when crouching would not have reduced the damage (fire, a bomb from the sky). */
      ignoresCrouch?: true;
      healthLeft: number;
      x: number;
      y: number;
    }
  | {
      /** A moving part's author-declared sound (moving-parts B2; level file `data-*-sound`). */
      type: "partSound";
      soundId: string;
      x: number;
      y: number;
    }
  | {
      type: "playerEliminated";
      victimSlot: number;
      byPlayerSlot: number | null;
      cause: EliminationCause;
      /**
       * The lethal hit dealt more damage than the health left (it would end below 0). The
       * knockout bursts on the spot instead of flying first (knockout feature).
       */
      overkill: boolean;
      /** Set for a crush: the squeeze the pancake and its splats follow (knockout feature). */
      squeeze?: CrushSqueeze;
      /** The victim's feet point and velocity right after the lethal hit's knockback. */
      x: number;
      y: number;
      vx: number;
      vy: number;
    }
  | {
      /** A spray weapon (torch, freeze ray) started spraying: its start cue. */
      type: "sprayStarted";
      itemId: SprayWeaponItemId;
      slot: number;
      x: number;
      y: number;
    }
  | {
      type: "rocketFired";
      kind: RocketKind;
      slot: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
    }
  | { type: "explosion"; byPlayerSlot: number | null; x: number; y: number; radius: number }
  | {
      type: "terrainDestroyed";
      x: number;
      y: number;
      materialId: string;
      /** Catalog colour of the destroyed cells (debris colour). */
      colorId: string;
      cells: number;
      /** From the content catalog's material entry. */
      effectId: string;
      soundId: string;
    }
  | { type: "pickupSpawned"; itemId: WeaponItemId; x: number; y: number }
  | { type: "pickupCollected"; itemId: string; slot: number };

export type CombatEvent = CombatEventBody & {
  /** Monotonic sequence number: consumers remember the last one they read. */
  seq: number;
  /** Sim time of the event, seconds. */
  timeSeconds: number;
};

export interface CombatState {
  /** Keyed by player id. */
  fighters: Map<string, FighterState>;
  rockets: RocketState[];
  /** Recent events, oldest first; pruned after `combat.eventRetentionSeconds`. */
  events: CombatEvent[];
  /** Held beams ending each other this step (beam-clash D1), for the steam and its sound. */
  beamClashes: BeamClash[];
  /**
   * Extra chunks the next direct hit takes this step, by victim slot (used up by that hit; not
   * fire: it melts, it does not break). The match fills it each step from the elements (a frozen blob's block shatters:
   * `ice.blob.shatterDamage`); combat only reads it.
   */
  bonusDamage: Map<number, number>;
  /** Heals per player id over the match (monotonic; the health pickup sound, health-pickups D5). */
  healCounts: Record<string, number>;
  nextSeq: number;
  nextEntityId: number;
}
