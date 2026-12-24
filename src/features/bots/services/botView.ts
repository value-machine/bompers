import type { Rect, Vec2 } from "@/shared/types/gameGeometry.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import { isSolidAt, type ArenaState, type TerrainGrid } from "@/features/arena/api/arenaApi";
import type { BlobFireState } from "@/features/blob-fire/api/blobFireApi";
import type { BombsState } from "@/features/bombs/api/bombsApi";
import type { CollectiblesState } from "@/features/collectibles/api/collectiblesApi";
import type { CombatState, FighterState } from "@/features/combat/api/combatApi";
import type { DiveState } from "@/features/dive/api/diveApi";
import type { FireState } from "@/features/fire/api/fireApi";
import type { FixedPickup } from "@/features/fixed-pickups/api/fixedPickupsApi";
import type { IceState } from "@/features/ice/api/iceApi";
import type { PlayerState } from "@/features/player/api/playerApi";

/**
 * What a bot may look at: the slices of the round it needs, each typed by its own feature. The
 * match's `GameState` fits as it is, so this feature never imports match and match uses bots
 * (through `computer-players`) without an import cycle. Read only: a bot acts through its `PlayerInput` alone.
 */
export interface BotView {
  readonly timeSeconds: number;
  readonly tunables: GameTunables;
  readonly arena: ArenaState;
  readonly killZone: Rect;
  readonly players: readonly PlayerState[];
  readonly combat: CombatState;
  readonly dive: DiveState;
  readonly fire: FireState;
  readonly blobFire: BlobFireState;
  readonly ice: IceState;
  readonly collectibles: CollectiblesState;
  readonly fixedPickups: readonly FixedPickup[];
  readonly bombs: BombsState | null;
}

/** The bot's own blob while it is in play. */
export interface BotSelf {
  player: PlayerState;
  fighter: FighterState;
}

/** The blob in `slot`, or null while it is not in play (not joined, or waiting to respawn). */
export function selfIn(view: BotView, slot: number): BotSelf | null {
  const player = view.players.find((candidate) => candidate.slot === slot);
  const fighter = player && view.combat.fighters.get(player.id);
  return player && fighter && !fighter.eliminated ? { player, fighter } : null;
}

/** Every other blob in play. */
export const rivalsOf = (view: BotView, slot: number): PlayerState[] =>
  view.players.filter(
    (player) => player.slot !== slot && view.combat.fighters.get(player.id)?.eliminated === false
  );

/** Sampling step of the line-of-sight test, world units (thinner than any level's walls). */
const SIGHT_STEP = 8;

/** True when no terrain lies on the straight line between two points. */
export function hasClearLine(terrain: TerrainGrid, from: Vec2, to: Vec2): boolean {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / SIGHT_STEP);
  for (let i = 1; i < steps; i += 1) {
    const k = i / steps;
    if (isSolidAt(terrain, from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k)) {
      return false;
    }
  }
  return true;
}
