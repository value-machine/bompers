import type { Rect, Vec2 } from "@/shared/types/gameGeometry.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import type { MotionPose } from "@/shared/types/levelMotion.types";
import { unposePoint } from "@/shared/utils/levelMotion";
import { EMPTY_CELL, type MoverBody, type TerrainGrid } from "@/features/arena/api/arenaApi";
import type {
  ForecastStart,
  MovePlan,
  ResetPoint,
} from "@/features/way-finding/types/wayFinding.types";

/** A forecast under way: what it runs through, where its body is, and what it touches. */

/**
 * Where a move would end: a coarse blob run forward over the live terrain. It is a bot's guess,
 * like a player's feel for a jump, not a second controller: it knows running, jumping, falling,
 * wall jumps, a headbutt's straight flight, headbutt resets, walls, slopes and where moving parts
 * will be, and nothing about blobs, balls or rolls. It reads the terrain as it is now, so a
 * blown-out hole is an edge like any other.
 * Second copy (code-style F2) of the controller's running and falling in
 * `features/player/services/playerController.ts`, on purpose coarse: never move a real blob with it.
 */

/** Seconds per forecast step: half the sim's rate is close enough. */
export const DT = 1 / 60;

/** A moving part as a forecast sees it: known to pass by, like a player who has watched it. */
export interface MovingPart {
  /** Index in `TerrainGrid.movers`. */
  index: number;
  body: MoverBody;
}

/** The poses of a world's moving parts per forecast step, worked out once for all its forecasts. */
export interface PoseTrack {
  /** Sim time of step 0. */
  startsAt: number;
  steps: (readonly MotionPose[])[];
}

/** What a forecast runs through. */
export interface ForecastWorld {
  /** The static terrain (no moving parts). */
  terrain: TerrainGrid;
  /** Leaving it is lethal. */
  killZone: Rect;
  tunables: GameTunables;
  /** Grip of the ground it starts on, 0 (ice) … 1; assumed for the whole move. */
  grip: number;
  /** How much a freeze ray slows it and weighs it down, 0 … 1 (`chillSlow`). */
  chill: number;
  /** Moving parts near enough to matter, and where they are from the start of the move on. */
  parts: readonly MovingPart[];
  poses: PoseTrack;
  /** With moving parts about, it looks this many seconds on after the landing (`crushedLater`). */
  safeFor: number;
  /** Headbutt resets it may use on the way. */
  resets: readonly ResetPoint[];
}

export interface Body extends ForecastStart {
  time: number;
  /** Stick now: a climb turns it round at every wall. */
  moveX: number;
  climbs: number;
  /** When a climb up one wall turns back to it. */
  turnsAt: number;
  /** The part it stands on (index into `world.parts`), or −1. */
  riding: number;
}

/** A move under way: the body, and what it has done so far. */
export interface Run {
  body: Body;
  plan: MovePlan;
  world: ForecastWorld;
  /** Each part's pose at this step and the one before. */
  poses: readonly MotionPose[];
  before: readonly MotionPose[];
  step: number;
  /** Indices of the parts near enough to touch in this step. */
  close: number[];
  /** It leaves the ground: the stick is held until it lands. */
  flight: boolean;
  /** Ground touched before this is not the landing: a headbutt is still to come. */
  landsAfter: number;
  landed: boolean;
  crushed: boolean;
  diveSpent: boolean;
  /** The reset it touched, and when it can headbutt again. */
  reset: { id: number; readyAt: number } | null;
}

/** `isSolidAt` of one grid's own samples, read off the cells: a forecast asks it thousands of times. */
const groundAt = ({ cells, cellSize, widthCells, heightCells }: TerrainGrid, p: Vec2): boolean => {
  const cx = Math.floor(p.x / cellSize);
  const cy = Math.floor(p.y / cellSize);
  if (cx < 0 || cy < 0 || cx >= widthCells || cy >= heightCells) return false;
  return cells[cy * widthCells + cx] !== EMPTY_CELL;
};

const partCovers = ({ world, poses, close }: Run, p: Vec2): boolean => {
  for (const i of close) {
    const { field, origin, pivot } = world.parts[i]!.body;
    const rest = unposePoint(poses[i]!, pivot, p);
    if (groundAt(field, { x: rest.x - origin.x, y: rest.y - origin.y })) return true;
  }
  return false;
};

export const solidAt = (run: Run, x: number, y: number): boolean =>
  groundAt(run.world.terrain, { x, y }) || (run.close.length > 0 && partCovers(run, { x, y }));

/** The blob's side is in a wall at chest or head height: −1 left, 1 right, 0 free. */
export const blockedSide = (run: Run, x: number, y: number): -1 | 0 | 1 => {
  const { width, height } = run.world.tunables.player;
  const reach = width / 2 - 1;
  for (const up of [height * 0.5, height * 0.95]) {
    if (solidAt(run, x - reach, y - up)) return -1;
    if (solidAt(run, x + reach, y - up)) return 1;
  }
  return 0;
};

/** Ground under any part of the feet at height `y`. */
export const feetOn = (run: Run, x: number, y: number): boolean => {
  const reach = run.world.tunables.player.width * 0.25;
  return solidAt(run, x, y) || solidAt(run, x - reach, y) || solidAt(run, x + reach, y);
};
