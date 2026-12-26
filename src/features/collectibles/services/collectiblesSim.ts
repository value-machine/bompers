import type { GameTunables } from "@/shared/types/gameTunables.types";
import type { LevelCollectible } from "@/features/level/api/levelApi";
import type { PlayerState } from "@/features/player/api/playerApi";
import { downAt, isUpright } from "@/shared/utils/localDown";
import { fallStep, tickDropTimer } from "@/shared/utils/dropMotion";
import { squareAround } from "@/shared/utils/shapeGeometry";
import { firstToucher } from "@/features/collectibles/services/skyDrops";
import { createWeaponCratesState } from "@/features/collectibles/services/weaponCrates";
import type {
  CollectiblesState,
  OrbCollected,
  PickupBurst,
  PointOrb,
} from "@/features/collectibles/types/collectibles.types";

/**
 * Point-orb system (weapon crates: `weaponCrates.ts`; the touch test: `skyDrops.ts`; falling and
 * the drop timer: `@/shared/utils/dropMotion`).
 * Deterministic schedule (no randomness in the sim, like combat D6): after
 * `firstDelaySeconds`, then every `intervalSeconds` while fewer than `maxActive` orbs exist,
 * the next free `point-orb` collectible point (round-robin) gets an orb `dropHeight` above it
 * (near planets: `planetDropHeight` out along the point's own down, so it does not start inside
 * the next planet). The orb falls straight onto its authored point and hovers there (no terrain
 * collision, so a blasted floor never strands it). The first player touching it takes it.
 */
export const POINT_ORB_ITEM = "point-orb";

export function createCollectiblesState(tunables: GameTunables): CollectiblesState {
  return {
    orbs: [],
    spawnTimer: tunables.collectibles.firstDelaySeconds,
    nextPointIndex: 0,
    nextId: 1,
    crates: createWeaponCratesState(tunables),
    bursts: [],
    orbCounts: {},
  };
}

export interface StepCollectiblesArgs {
  collectibles: CollectiblesState;
  /** The level's collectible points; only `point-orb` items spawn orbs. */
  points: readonly LevelCollectible[];
  /** Players in play (waiting-to-respawn players cannot collect). */
  players: readonly PlayerState[];
  tunables: GameTunables;
  dt: number;
}

/** The next point index (round-robin from `nextPointIndex`) that takes an orb, or -1. */
function nextFreePoint(state: CollectiblesState, points: readonly LevelCollectible[]): number {
  for (let k = 0; k < points.length; k += 1) {
    const index = (state.nextPointIndex + k) % points.length;
    const point = points[index];
    const taken = state.orbs.some((orb) => orb.pointIndex === index);
    if (point?.itemId === POINT_ORB_ITEM && !taken) return index;
  }
  return -1;
}

function spawnOrb(args: StepCollectiblesArgs): void {
  const { collectibles: state, points, tunables } = args;
  const index = nextFreePoint(state, points);
  const point = points[index];
  if (!point) return;
  state.nextPointIndex = (index + 1) % points.length;
  const { dropHeight, planetDropHeight } = tunables.collectibles;
  const down = downAt(tunables.world, point.at);
  const height = isUpright(down) ? dropHeight : planetDropHeight;
  state.orbs.push({
    id: state.nextId,
    pointIndex: index,
    x: point.at.x - down.x * height,
    y: point.at.y - down.y * height,
    rest: { ...point.at },
    down,
    vy: 0,
    ageSeconds: 0,
    restSeconds: 0,
  });
  state.nextId += 1;
}

function stepSchedule(args: StepCollectiblesArgs): void {
  const { collectibles: state, tunables, dt } = args;
  const schedule = tunables.collectibles;
  const tick = tickDropTimer(state.spawnTimer, { schedule, active: state.orbs.length, dt });
  state.spawnTimer = tick.timer;
  if (tick.due) spawnOrb(args);
}

/** How far the orb still has to fall to its point. */
const heightOver = ({ x, y, rest, down }: PointOrb): number =>
  (rest.x - x) * down.x + (rest.y - y) * down.y;

function fall(orb: PointOrb, tunables: GameTunables, dt: number): void {
  orb.ageSeconds += dt;
  if (heightOver(orb) <= 0) {
    orb.restSeconds += dt;
    return;
  }
  const { speed, move } = fallStep(orb, orb.vy, { world: tunables.world, dt, down: orb.down });
  orb.vy = speed;
  orb.x += move.x;
  orb.y += move.y;
  if (heightOver(orb) > 0) return;
  Object.assign(orb, orb.rest);
  orb.vy = 0;
}

function collector(orb: PointOrb, args: StepCollectiblesArgs): PlayerState | undefined {
  return firstToucher(squareAround(orb, args.tunables.collectibles.size), args.players);
}

/** A taken pickup's burst lasts as long as its longest part (`feel.pickup`). */
export const pickupBurstSeconds = ({
  ringSeconds,
  sparkSeconds,
  pieceSeconds,
}: PickupFeel): number => Math.max(ringSeconds, sparkSeconds, pieceSeconds);

type PickupFeel = GameTunables["feel"]["pickup"];

/** Ages every pickup burst one step and drops the finished ones. */
function ageBursts(bursts: PickupBurst[], tunables: GameTunables, dt: number): PickupBurst[] {
  const life = pickupBurstSeconds(tunables.feel.pickup);
  for (const burst of bursts) burst.ageSeconds += dt;
  return bursts.filter((burst) => burst.ageSeconds < life);
}

function take(state: CollectiblesState, orb: PointOrb, slot: number): OrbCollected {
  state.orbCounts[slot] = (state.orbCounts[slot] ?? 0) + 1;
  const { id, x, y, down } = orb;
  state.bursts.push({ id, itemId: POINT_ORB_ITEM, x, y, down, ageSeconds: 0 });
  return { slot, x, y };
}

/**
 * Advances point-orb spawns, falls and pickups one step, and ages the pickup bursts. Returns the
 * orbs taken this step. Weapon crates step separately (`stepWeaponCrates`), at combat's point in
 * the step order; their bursts are aged here too, once per step.
 */
export function stepCollectibles(args: StepCollectiblesArgs): OrbCollected[] {
  const state = args.collectibles;
  state.bursts = ageBursts(state.bursts, args.tunables, args.dt);
  stepSchedule(args);
  const collected: OrbCollected[] = [];
  state.orbs = state.orbs.filter((orb) => {
    fall(orb, args.tunables, args.dt);
    const player = collector(orb, args);
    if (!player) return true;
    collected.push(take(state, orb, player.slot));
    return false;
  });
  return collected;
}
