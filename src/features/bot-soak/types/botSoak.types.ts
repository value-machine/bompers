import type { WeaponItemId } from "@/shared/types/weaponItems.types";

/** What dealt damage, as the balance table names it. */
export type AttackId =
  | WeaponItemId
  | "headbutt"
  | "kart"
  | "bomb"
  /** Fire nobody gets credit for: ground still burning from an earlier torch. */
  | "burning-ground";

export interface AttackTally {
  hits: number;
  /** Health chunks the victims really lost. */
  damage: number;
  /** Lethal hits. */
  knockouts: number;
  /** Victims credited to it that then fell off the map or were crushed. */
  knockedOff: number;
}

/**
 * A finding of the soak. `error`, `not-finite` and `stuck` (it hardly moves whatever it presses)
 * point at the game; `lost` (it moves but gets nowhere) at the bot's way-finding.
 */
export interface RoundProblem {
  kind: "error" | "not-finite" | "stuck" | "lost" | "unfinished";
  atSeconds: number;
  slot: number | null;
  detail: string;
}

/** One finished bot round, as plain data (it crosses a process boundary). */
export interface RoundResult {
  levelId: string;
  survival: boolean;
  seed: number;
  seconds: number;
  /** Points per slot (survival: seconds survived). */
  scores: number[];
  attacks: Partial<Record<AttackId, AttackTally>>;
  /** Weapon crates taken. */
  pickups: Partial<Record<WeaponItemId, number>>;
  orbs: number;
  points: { orbs: number; knockouts: number; penalties: number };
  /** Eliminations nobody gets credit for. */
  alone: { falls: number; crushes: number };
  /** The one-heart duel after a tie at 0:00, or null: its length, restarts included, and how many it ended on. */
  duel: { seconds: number; restarts: number; winners: number } | null;
  problems: RoundProblem[];
}
