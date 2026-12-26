import type { Rect, Vec2 } from "@/shared/types/gameGeometry.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import type { MotionPose } from "@/shared/types/levelMotion.types";
import type { LocalDown } from "@/shared/types/localDown.types";
import { unposePoint } from "@/shared/utils/levelMotion";
import { fromBody } from "@/shared/utils/localDown";
import {
  EMPTY_CELL,
  gridDistanceAt,
  type MoverBody,
  type TerrainGrid,
} from "@/features/arena/api/arenaApi";
import { UPRIGHT, pullAt } from "@/features/way-finding/services/planetGround";
import type {
  ForecastStart,
  MovePlan,
  ResetPoint,
} from "@/features/way-finding/types/wayFinding.types";

/** A forecast under way: what it runs through, where its body is, and what it touches. */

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
  down: Vec2;
  time: number;
  /** Stick now: a climb turns it round at every wall. */
  moveX: number;
  climbs: number;
  /** When a climb up one wall turns back to it. */
  turnsAt: number;
  /** The part it stands on (index into `world.parts`), or −1. */
  riding: number;
}

/** Where a body that is not upright stands, for the length of one step. */
interface Frame extends Vec2 {
  down: LocalDown;
  /** There is nothing solid anywhere this step could reach. */
  isClear: boolean;
}

/** A move under way: the body, and what it has done so far. */
export interface Run {
  body: Body;
  /** While it makes a step around planets: its feet and its down. The body then stands at 0, 0. */
  frame: Frame | null;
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
  /** Where its feet first touched the ground after the flight. */
  landing: Vec2 | null;
  crushed: boolean;
  /** Down a drain, or so close past one that the real move may end in it. */
  drained: boolean;
  nearDrain: boolean;
  /** Its headbutt's way in the world, once it has begun. */
  diveWay: Vec2 | null;
  diveSpent: boolean;
  /** The reset it touched, and when it can headbutt again. */
  reset: { id: number; readyAt: number } | null;
  /** Seconds a stream has carried it now; 0 while none does. */
  carriedFor: number;
  /** No stream takes it before this: it has just jumped out of one. */
  releasedUntil: number;
}

/** `isSolidAt` of one grid's own samples, read off the cells: a forecast asks it thousands of times. */
const groundAt = (grid: TerrainGrid, x: number, y: number): boolean => {
  const { cells, cellSize, widthCells, heightCells } = grid;
  const cx = Math.floor(x / cellSize);
  const cy = Math.floor(y / cellSize);
  if (cx < 0 || cy < 0 || cx >= widthCells || cy >= heightCells) return false;
  return cells[cy * widthCells + cx] !== EMPTY_CELL;
};

const partCovers = ({ world, poses, close }: Run, p: Vec2): boolean => {
  for (const i of close) {
    const { field, origin, pivot } = world.parts[i]!.body;
    const rest = unposePoint(poses[i]!, pivot, p);
    if (groundAt(field, rest.x - origin.x, rest.y - origin.y)) return true;
  }
  return false;
};

/** A point as the body's step sees it → the world. */
export function worldPoint({ frame }: Run, p: Vec2): Vec2 {
  if (!frame) return p;
  const by = fromBody(frame.down, p);
  return { x: frame.x + by.x, y: frame.y + by.y };
}

export const solidAt = (run: Run, x: number, y: number): boolean => {
  const { frame, close, world } = run;
  const wx = frame ? frame.x + x * frame.down.y + y * frame.down.x : x;
  const wy = frame ? frame.y + y * frame.down.y - x * frame.down.x : y;
  return groundAt(world.terrain, wx, wy) || (close.length > 0 && partCovers(run, { x: wx, y: wy }));
};

/** The middle of the body in the world, between two steps. */
export const middleOf = ({ body, world }: Run): Vec2 => {
  const half = world.tunables.player.height / 2;
  return { x: body.x - body.down.x * half, y: body.y - body.down.y * half };
};

/** Squares of open space around planets, looked at once each, world units. */
const SQUARE = 16;

/** A body, and how far it gets in one step, stay this near the square its middle is in. */
const REACH = 36;

enum Space {
  Unknown,
  Open,
  Ground,
}

/** By the samples themselves: a view of the same ground without its moving parts shares them. */
const spaces = new WeakMap<TerrainGrid["cells"], Map<number, Space>>();

/** A reading of the terrain field at its farthest leaves this many samples around it surely free. */
const FREE_SAMPLES = 4;

/** Is there ground within reach of a square? A few readings of the terrain field cover it. */
function lookAround(terrain: TerrainGrid, column: number, row: number): Space {
  const free = FREE_SAMPLES * terrain.cellSize;
  const side = SQUARE + REACH * 2;
  const count = Math.ceil(side / (free * Math.SQRT2));
  const stride = side / count;
  for (let i = 0; i < count * count; i += 1) {
    const x = column * SQUARE - REACH + (Math.floor(i / count) + 0.5) * stride;
    const y = row * SQUARE - REACH + ((i % count) + 0.5) * stride;
    if (gridDistanceAt(terrain, { x, y }) > -free - terrain.cellSize / 2) return Space.Ground;
  }
  return Space.Open;
}

/**
 * No static ground anywhere near, so a flight between planets need not look for it at every step.
 * Ground is only ever blown away: open space stays open, and a square next to a new crater is
 * looked at closely as before.
 */
function isClearAt(terrain: TerrainGrid, { x, y }: Vec2): boolean {
  const known = spaces.get(terrain.cells) ?? new Map<number, Space>();
  if (known.size === 0) spaces.set(terrain.cells, known);
  const column = Math.floor(x / SQUARE);
  const row = Math.floor(y / SQUARE);
  const key = column * 100_003 + row;
  let space = known.get(key) ?? Space.Unknown;
  if (space === Space.Unknown) {
    space = lookAround(terrain, column, row);
    known.set(key, space);
  }
  return space === Space.Open;
}

/**
 * Stands the body in its own frame for one step (planet-gravity): turned about its middle so that
 * its down is +y. On the ground its speed follows the ground round; in the air it keeps its way
 * through the world. The same idea as `stepFallingToward`, for a forecast; written out in plain
 * numbers, as a forecast does this at every step and what it throws away stalls a frame later.
 */
export function enterFrame(run: Run): void {
  const { body, world } = run;
  const half = world.tunables.player.height / 2;
  const middle = middleOf(run);
  const down = pullAt(world.tunables.world, middle);
  if (!body.grounded) {
    const cos = down.x * body.down.x + down.y * body.down.y;
    const sin = down.y * body.down.x - down.x * body.down.y;
    const { vx, vy } = body;
    body.vx = vx * cos + vy * sin;
    body.vy = vy * cos - vx * sin;
  }
  const isClear = run.close.length === 0 && isClearAt(world.terrain, middle);
  run.frame = { x: middle.x + down.x * half, y: middle.y + down.y * half, down, isClear };
  body.x = 0;
  body.y = 0;
  body.down = down;
}

/** Back into the world after the step. */
export function leaveFrame(run: Run): void {
  const { body } = run;
  const at = worldPoint(run, body);
  body.x = at.x;
  body.y = at.y;
  run.frame = null;
}

/** Its down in the frame its step is in: straight down when it stands upright. */
export const downOf = ({ frame }: Run): Vec2 => frame?.down ?? UPRIGHT;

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
