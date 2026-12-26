import type { GameTunables } from "@/shared/types/gameTunables.types";
import type { Rect, Vec2 } from "@/shared/types/gameGeometry.types";
import { rectHitsSolid, type TerrainGrid } from "@/features/arena/api/arenaApi";
import type { LevelDrop } from "@/features/level/api/levelApi";
import type { PlayerState } from "@/features/player/api/playerApi";
import { rectHits, turnTerrain } from "@/features/turned-terrain/api/turnedTerrainApi";
import { downAt, isInDrain, isUpright } from "@/shared/utils/localDown";
import { squareAround } from "@/shared/utils/shapeGeometry";
import { fallStep, tickDropTimer } from "@/shared/utils/dropMotion";
import { firstToucher } from "@/features/collectibles/services/skyDrops";
import type {
  CrateStepResult,
  PickupBurst,
  WeaponCrate,
  WeaponCratesState,
} from "@/features/collectibles/types/collectibles.types";

/**
 * Weapon crates (GDD § 3, § 4: weapons fall from the sky). Deterministic schedule: after
 * `firstDelaySeconds`, then every `intervalSeconds` while fewer than `maxActive` lie in the
 * arena, the next drop point (round-robin) releases a weapon crate. Which weapon: the match's
 * weapons setting (`tunables.match.weaponIds`, level-direction D6) in turn, by a counter over all
 * released crates (homing-missiles D4); an empty setting drops no crates. Crates fall toward the
 * down of the place they are at (`fallStep`: straight down, or onto a planet), land on terrain (and fall again when the ground is blasted away), vanish out of
 * bounds, and are taken by the first player touching them. Combat arms the collector (`match`
 * hands it the step result). Numbers: the `combat.drops` tunables.
 */
export const createWeaponCratesState = (tunables: GameTunables): WeaponCratesState => ({
  list: [],
  dropTimer: tunables.combat.drops.firstDelaySeconds,
  nextDropIndex: 0,
  nextItemIndex: 0,
  nextId: 1,
  landCount: 0,
});

export interface StepWeaponCratesArgs {
  crates: WeaponCratesState;
  /** The level's drop points. */
  drops: readonly LevelDrop[];
  /** Players who can take a crate (in play and not eliminated). */
  players: readonly PlayerState[];
  terrain: TerrainGrid;
  /** The in-bounds area (the match passes its kill zone): a crate below it or beside it vanishes. */
  bounds: Rect;
  tunables: GameTunables;
  dt: number;
  /** Where a taken crate's burst goes (the collectibles state's `bursts`; render only). */
  bursts: PickupBurst[];
}

/** The crate's box as it sees itself: standing up, its feet at `x`, `y`. */
const standingBox = (crate: WeaponCrate, size: number): Rect => ({
  x: crate.x - size / 2,
  y: crate.y - size,
  w: size,
  h: size,
});

/** Middle of the crate's box, wherever its down points. */
export const crateCenter = (crate: Pick<WeaponCrate, "x" | "y" | "down">, size: number): Vec2 => ({
  x: crate.x - (crate.down.x * size) / 2,
  y: crate.y - (crate.down.y * size) / 2,
});

/** The box a player touches; one turned to a planet is a level square around the same middle. */
const touchBox = (crate: WeaponCrate, size: number): Rect =>
  isUpright(crate.down) ? standingBox(crate, size) : squareAround(crateCenter(crate, size), size);

/** Does a box around the crate's feet, in the crate's own upright frame, hit terrain? */
function hits(terrain: TerrainGrid, crate: WeaponCrate, box: Rect): boolean {
  if (isUpright(crate.down)) return rectHitsSolid(terrain, box);
  return rectHits(turnTerrain(terrain, { pivot: crate, down: crate.down }), box);
}

function spawnCrate(args: StepWeaponCratesArgs, result: CrateStepResult): void {
  const { crates: state, drops } = args;
  const weapons = args.tunables.match.weaponIds;
  if (weapons.length === 0) return;
  const drop = drops[state.nextDropIndex % drops.length];
  state.nextDropIndex += 1;
  const itemId = weapons[state.nextItemIndex % weapons.length];
  if (!drop || !itemId) return;
  state.nextItemIndex += 1;
  state.list.push({
    id: state.nextId,
    itemId,
    x: drop.at.x,
    y: drop.at.y,
    down: downAt(args.tunables.world, drop.at),
    vy: 0,
    grounded: false,
    ageSeconds: 0,
    groundedSeconds: 0,
  });
  state.nextId += 1;
  result.spawned.push({ itemId, x: drop.at.x, y: drop.at.y });
}

function stepDropSchedule(args: StepWeaponCratesArgs, result: CrateStepResult): void {
  const { crates: state, drops, tunables, dt } = args;
  const schedule = tunables.combat.drops;
  const tick = tickDropTimer(state.dropTimer, { schedule, active: state.list.length, dt });
  state.dropTimer = tick.timer;
  if (tick.due && drops.length > 0) spawnCrate(args, result);
}

/** A turned crate is lifted out of the ground it entered in steps of this size, world units. */
const LIFT_STEP = 0.25;

/** Puts a crate that entered the ground onto it: on the cell row's top, or lifted along its down. */
function setOnGround(terrain: TerrainGrid, crate: WeaponCrate, size: number): void {
  const cell = terrain.cellSize;
  if (isUpright(crate.down)) {
    crate.y = Math.floor(crate.y / cell) * cell;
    return;
  }
  for (let lift = 0; lift < size && hits(terrain, crate, standingBox(crate, size)); ) {
    crate.x -= crate.down.x * LIFT_STEP;
    crate.y -= crate.down.y * LIFT_STEP;
    lift += LIFT_STEP;
  }
}

/** The crate comes to rest where it is; counts the landing (its sound). */
function land(state: WeaponCratesState, crate: WeaponCrate): void {
  crate.vy = 0;
  crate.grounded = true;
  crate.groundedSeconds = 0;
  delete crate.floatedSeconds;
  state.landCount += 1;
}

/** Ages the crate; true while it still rests on terrain (the floor under it may be blasted away). */
function stillGrounded(args: StepWeaponCratesArgs, crate: WeaponCrate): boolean {
  const below = { ...standingBox(crate, args.tunables.combat.drops.size), y: crate.y, h: 1 };
  crate.ageSeconds += args.dt;
  if (crate.grounded && hits(args.terrain, crate, below)) {
    crate.groundedSeconds += args.dt;
    return true;
  }
  crate.grounded = false;
  crate.groundedSeconds = 0;
  return false;
}

/** Falls in half-cell sub-steps and lands on the ground it enters. */
function fall(args: StepWeaponCratesArgs, crate: WeaponCrate): void {
  const { terrain, tunables, dt } = args;
  const size = tunables.combat.drops.size;
  const cell = terrain.cellSize;
  if (stillGrounded(args, crate)) return;
  const { world } = tunables;
  // Floated long enough, it sinks to a planet: crates in the air use up the few there may be.
  const sinks = (crate.floatedSeconds ?? 0) >= world.stream.crateSeconds;
  const { down, speed, move, floats } = fallStep(crateCenter(crate, size), crate.vy, {
    world,
    dt,
    sinks,
  });
  if (floats) crate.floatedSeconds = (crate.floatedSeconds ?? 0) + dt;
  crate.down = down;
  crate.vy = speed;
  // A stream moves it sideways too; a plain fall goes `speed` far.
  const distance = Math.max(speed * dt, Math.hypot(move.x, move.y) - 1e-6);
  const steps = Math.max(1, Math.ceil(distance / (cell / 2)));
  for (let i = 0; i < steps; i += 1) {
    crate.x += move.x / steps;
    crate.y += move.y / steps;
    if (!hits(terrain, crate, standingBox(crate, size))) continue;
    setOnGround(terrain, crate, size);
    land(args.crates, crate);
    return;
  }
}

/** Advances drops, falls and pickups one step. Returns what spawned and who took what. */
export function stepWeaponCrates(args: StepWeaponCratesArgs): CrateStepResult {
  const result: CrateStepResult = { spawned: [], collected: [] };
  stepDropSchedule(args, result);
  const size = args.tunables.combat.drops.size;
  args.crates.list = args.crates.list.filter((crate) => {
    fall(args, crate);
    // Drop points may sit above the bounds top; only the bottom and sides remove a crate.
    const { x, w, y, h } = args.bounds;
    if (crate.y > y + h || crate.x < x || crate.x > x + w) return false;
    if (isInDrain(args.tunables.world, crateCenter(crate, size))) return false;
    const player = firstToucher(touchBox(crate, size), args.players);
    if (!player) return true;
    result.collected.push({ itemId: crate.itemId, slot: player.slot });
    const { id, itemId, down } = crate;
    args.bursts.push({ id, itemId, x: crate.x, y: crate.y, down, ageSeconds: 0 });
    return false;
  });
  return result;
}
