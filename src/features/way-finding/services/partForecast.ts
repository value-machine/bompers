import type { Rect, Vec2 } from "@/shared/types/gameGeometry.types";
import type { MotionPose } from "@/shared/types/levelMotion.types";
import { motionPose, posePoint, unposePoint } from "@/shared/utils/levelMotion";
import { toBody } from "@/shared/utils/localDown";
import { gridDistanceAt, moverDistanceAt, type MoverBody } from "@/features/arena/api/arenaApi";
import {
  DT,
  downOf,
  middleOf,
  worldPoint,
  type ForecastWorld,
  type MovingPart,
  type Run,
} from "@/features/way-finding/services/forecastRun";
import type { Footing } from "@/features/way-finding/types/wayFinding.types";

/**
 * Moving parts in a forecast: where they will be, the ride on top of one, the push from the side
 * and the squeeze against something solid. Coarse, like the rest of the forecast; the round's own
 * rules are in `features/movers/services/moverRide.ts` (second copy, code-style F2).
 */

/** A body and a fast blob move less than this in one step, a blob's height included. */
const CLOSE = 70;

/** The poses of the world's parts at forecast step `step` (0 = just before the move). */
export function posesAt({ parts, poses }: ForecastWorld, step: number): readonly MotionPose[] {
  const seconds = poses.startsAt + (step - 1) * DT;
  return (poses.steps[step] ??= parts.map(({ body }) => motionPose(body.motion, seconds)));
}

/** How far part `i` moves the point `p` in this step. */
function carriedBy(run: Run, i: number, p: Vec2): Vec2 {
  const { pivot } = run.world.parts[i]!.body;
  const to = posePoint(run.poses[i]!, pivot, unposePoint(run.before[i]!, pivot, p));
  return { x: to.x - p.x, y: to.y - p.y };
}

/** Notes which parts are near enough to touch before the next step. */
export function findClose({ body, world, poses, close }: Run): void {
  close.length = 0;
  for (let i = 0; i < world.parts.length; i += 1) {
    const { pivot, reach } = world.parts[i]!.body;
    const { dx, dy } = poses[i]!;
    const near = reach + CLOSE;
    const [x, y] = [body.x - pivot.x - dx, body.y - pivot.y - dy];
    if (x * x + y * y < near * near) close.push(i);
  }
}

/** The part under the feet, or −1. One that covers the body itself is beside it, not under it. */
export function partUnder({ body, world, close }: Run, poses: readonly MotionPose[]): number {
  const { down } = body;
  const under = { x: body.x + down.x * 2, y: body.y + down.y * 2 };
  const inside = { x: body.x - down.x * 8, y: body.y - down.y * 8 };
  const holds = (i: number): boolean => {
    const part = world.parts[i]!.body;
    return (
      moverDistanceAt(part, under, poses[i]) > -3 && moverDistanceAt(part, inside, poses[i]) <= 0
    );
  };
  return close.find(holds) ?? -1;
}

/** Off a moving part it keeps the part's speed, up to run speed, as the round does. */
export function leavePart(run: Run): void {
  const { body } = run;
  if (body.riding < 0) return;
  const by = toBody(downOf(run), carriedBy(run, body.riding, worldPoint(run, body)));
  const speed = Math.hypot(by.x, by.y) / DT;
  const keep = Math.min(1, run.world.tunables.player.runSpeed / Math.max(1, speed)) / DT;
  body.vx += by.x * keep;
  body.vy += by.y * keep;
  body.riding = -1;
}

/** A part that runs into the body takes it along; against something solid it crushes it. */
function pushedBy(run: Run, i: number): void {
  const { body, world } = run;
  const { width, crushGapFraction } = world.tunables.player;
  const centre = middleOf(run);
  const depth = moverDistanceAt(world.parts[i]!.body, centre, run.poses[i]) + width / 2;
  // Deeper than a touch: walking against its side only touches it.
  if (depth <= 2) return;
  const by = carriedBy(run, i, centre);
  const length = Math.hypot(by.x, by.y);
  if (length < 1e-6) return;
  const push = { x: (by.x / length) * depth, y: (by.y / length) * depth };
  const at = { x: centre.x + push.x, y: centre.y + push.y };
  const overlap = gridDistanceAt(world.terrain, at) + width / 2;
  if (overlap > width * (1 - crushGapFraction)) run.crushed = true;
  // Squeezed but alive it stays where it is; free, it is pushed along.
  if (overlap > 2) return;
  body.x += push.x;
  body.y += push.y;
}

/** The part it stands on carries it along. */
function ride(run: Run): void {
  const { body } = run;
  const by = carriedBy(run, body.riding, body);
  body.x += by.x;
  body.y += by.y;
}

/** The next step's poses, then the ride and the pushes they give. */
export function moveParts(run: Run): void {
  const { body } = run;
  if (run.world.parts.length === 0) return;
  run.step += 1;
  run.before = run.poses;
  run.poses = posesAt(run.world, run.step);
  findClose(run);
  if (run.close.length === 0) {
    body.riding = -1;
    return;
  }
  if (body.grounded) body.riding = partUnder(run, run.before);
  if (body.riding >= 0) ride(run);
  for (const i of run.close) {
    if (i !== body.riding) pushedBy(run, i);
  }
}

/** What it stands on, in the part's rest pose when that is a moving part. */
export function footingOf(run: Run): Footing | null {
  const { body, world } = run;
  if (!body.grounded) return null;
  const riding = world.parts.length > 0 ? partUnder(run, run.poses) : -1;
  if (riding < 0) return { x: body.x, y: body.y, part: -1 };
  const { index, body: part } = world.parts[riding]!;
  return { ...unposePoint(run.poses[riding]!, part.pivot, body), part: index };
}

const sweeps = new WeakMap<MoverBody, Rect>();

/** The box a part stays in all the way round. */
export function sweepOf(body: MoverBody): Rect {
  const known = sweeps.get(body);
  if (known) return known;
  const { motion, pivot, reach, origin, field } = body;
  const turns = motion.kind === "spin" || motion.kind === "swing";
  const [w, h] = [field.widthCells * field.cellSize, field.heightCells * field.cellSize];
  const offsets =
    motion.kind === "slide" ? [motion.offset] : motion.kind === "path" ? motion.offsets : [];
  const xs = [0, ...offsets.map(({ x }) => x)];
  const ys = [0, ...offsets.map(({ y }) => y)];
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const sweep = turns
    ? { x: pivot.x - reach, y: pivot.y - reach, w: reach * 2, h: reach * 2 }
    : {
        x: origin.x + left,
        y: origin.y + top,
        w: w + Math.max(...xs) - left,
        h: h + Math.max(...ys) - top,
      };
  sweeps.set(body, sweep);
  return sweep;
}

const isNear = (body: MoverBody, at: Vec2, range: number): boolean => {
  const { x, y, w, h } = sweepOf(body);
  return at.x > x - range && at.x < x + w + range && at.y > y - range && at.y < y + h + range;
};

/** Moving parts whose way comes within `range` of `at`, for a forecast from there. */
export const partsNear = (movers: readonly MoverBody[], at: Vec2, range: number): MovingPart[] =>
  movers.flatMap((body, index) => (isNear(body, at, range) ? [{ index, body }] : []));

/** Some part's way passes by where the body is now. */
export const isOnTheWay = ({ body, world }: Run): boolean =>
  world.parts.some((part) => isNear(part.body, body, CLOSE));
