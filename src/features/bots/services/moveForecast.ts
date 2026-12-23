import type { Rect, Vec2 } from "@/shared/types/gameGeometry.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import { fallSpeed } from "@/shared/utils/dropMotion";
import { isSolidAt, type TerrainGrid } from "@/features/arena/api/arenaApi";

/**
 * Where a move would end: a coarse blob run forward over the live terrain. It is a bot's guess,
 * like a player's feel for a jump, not a second controller: it knows running, jumping, falling,
 * a headbutt's straight flight, walls and slopes, and nothing about blobs, rolls or moving parts'
 * speed. It reads the terrain as it is now, so a blown-out hole is an edge like any other.
 * Second copy (code-style F2) of the controller's running and falling in
 * `features/player/services/playerController.ts`, on purpose coarse: never move a real blob with it.
 */
export interface MovePlan {
  /** Stick during the move. */
  moveX: number;
  /** Upward speed added at the start (a jump); 0 = none. */
  jumpSpeed: number;
  /** Sideways speed set at the start (a wall jump); null = keep. */
  launchX: number | null;
  /** Seconds the jump is held; a shorter hold cuts the rise. */
  jumpHold: number;
  /** A headbutt: when it starts, seconds into the move, and its unit direction. */
  dive: { after: number; direction: Vec2 } | null;
  /** On the ground: seconds the stick is held before braking. */
  walkSeconds: number;
}

export interface ForecastWorld {
  terrain: TerrainGrid;
  /** Leaving it is lethal. */
  killZone: Rect;
  tunables: GameTunables;
  /** Grip of the ground it starts on, 0 (ice) … 1; assumed for the whole move. */
  grip: number;
  /** How much a freeze ray slows it and weighs it down, 0 … 1 (`chillSlow`). */
  chill: number;
}

export interface ForecastStart {
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
}

export interface Forecast {
  /** Feet point where it comes to rest (or was, when the time ran out). */
  x: number;
  y: number;
  /** It leaves the kill zone, or is still falling after `MAX_SECONDS`. */
  lethal: boolean;
  /** Seconds until it stands (walking: until it lets go of the stick). */
  seconds: number;
  /** Closest its body centre comes to `watch`, and when. */
  nearest: { distance: number; atSeconds: number };
}

const DT = 1 / 60;
const MAX_SECONDS = 4;
/** Highest step a walk climbs per forecast step, and how far down it stays on a slope. */
const STEP_UP = 12;
const STEP_DOWN = 10;
/** Slower than this counts as standing. */
const REST_SPEED = 25;

interface Body extends ForecastStart {
  time: number;
}

/** The blob's side is in a wall at chest or head height. */
const sideBlocked = (world: ForecastWorld, x: number, y: number): boolean => {
  const { width, height } = world.tunables.player;
  const reach = width / 2 - 1;
  return [height * 0.5, height * 0.95].some(
    (up) =>
      isSolidAt(world.terrain, x - reach, y - up) || isSolidAt(world.terrain, x + reach, y - up)
  );
};

/** Ground under any part of the feet at height `y`. */
const feetOn = (world: ForecastWorld, x: number, y: number): boolean => {
  const reach = world.tunables.player.width * 0.25;
  return [0, -reach, reach].some((dx) => isSolidAt(world.terrain, x + dx, y));
};

function accelerate(body: Body, moveX: number, world: ForecastWorld): void {
  const p = world.tunables.player;
  const target = moveX * p.runSpeed * (1 - world.chill);
  const reversing = target !== 0 && body.vx * target < 0;
  const push = body.grounded ? p.groundAccel : p.airAccel;
  const brake = body.grounded ? p.groundDecel : p.airDecel;
  const rate = reversing ? p.turnAccel : target === 0 ? brake : push;
  const change = rate * (body.grounded ? world.grip : 1) * DT;
  body.vx += Math.max(-change, Math.min(change, target - body.vx));
}

/** One step along the ground: up and down slopes, stopped by walls, into the air past an edge. */
function walk(body: Body, world: ForecastWorld): void {
  const x = body.x + body.vx * DT;
  let y = body.y;
  while (y > body.y - STEP_UP && feetOn(world, x, y - 1)) y -= 2;
  if (feetOn(world, x, y - 1) || sideBlocked(world, x, y)) {
    body.vx = 0;
    return;
  }
  body.x = x;
  for (let down = 0; down <= STEP_DOWN; down += 2) {
    if (!feetOn(world, x, y + down)) continue;
    body.y = y + down;
    return;
  }
  body.y = y;
  body.vy = 0;
  body.grounded = false;
}

/** One step through the air by `dx, dy`: walls stop it sideways, ceilings upward, ground lands it. */
function fly(body: Body, by: Vec2, world: ForecastWorld): void {
  const parts = Math.max(1, Math.ceil(Math.max(Math.abs(by.x), Math.abs(by.y)) / 6));
  const { height } = world.tunables.player;
  for (let i = 0; i < parts; i += 1) {
    if (body.vx !== 0) {
      const x = body.x + by.x / parts;
      if (sideBlocked(world, x, body.y)) body.vx = 0;
      else body.x = x;
    }
    const y = body.y + by.y / parts;
    if (by.y < 0 && isSolidAt(world.terrain, body.x, y - height)) {
      body.vy = 0;
      return;
    }
    // Level flight just above the ground (a headbutt) is not a landing.
    if (by.y > 0 && feetOn(world, body.x, y)) {
      body.grounded = true;
      body.vy = 0;
      return;
    }
    body.y = y;
  }
}

function fall(body: Body, plan: MovePlan, world: ForecastWorld): void {
  if (body.vy < 0 && plan.jumpSpeed > 0 && Math.abs(body.time - plan.jumpHold) < DT / 2) {
    body.vy *= world.tunables.player.jumpCutMultiplier;
  }
  const { gravity, maxFallSpeed } = world.tunables.world;
  body.vy = fallSpeed(body.vy, { gravity: gravity * (1 + world.chill), maxFallSpeed }, DT);
  fly(body, { x: body.vx * DT, y: body.vy * DT }, world);
}

/** The headbutt's straight flight: true while it owns the body. */
function dive(body: Body, plan: MovePlan, world: ForecastWorld): boolean {
  if (!plan.dive) return false;
  const d = world.tunables.dive;
  const since = body.time - plan.dive.after;
  if (since < 0 || since >= d.windupSeconds + d.travelSeconds) return false;
  if (since < d.windupSeconds) return true;
  const { direction } = plan.dive;
  body.grounded = false;
  body.vx = direction.x * d.launchSpeed;
  body.vy = direction.y * d.launchSpeed;
  fly(body, { x: body.vx * DT, y: body.vy * DT }, world);
  // It leaves the flight at a share of its speed; a wall or the ground already stopped it.
  body.vx = Math.sign(body.vx) * Math.min(Math.abs(body.vx), d.launchSpeed * d.exitSpeedScale);
  body.vy *= d.exitSpeedScale;
  return !body.grounded;
}

const isOut = (body: Body, zone: Rect): boolean =>
  body.y > zone.y + zone.h || body.x < zone.x || body.x > zone.x + zone.w;

/** The start of a move: a jump or wall jump changes the speed at once. */
function launch(start: ForecastStart, plan: MovePlan): Body {
  const jumps = plan.jumpSpeed > 0;
  return {
    ...start,
    vx: plan.launchX ?? start.vx,
    vy: jumps ? -plan.jumpSpeed : start.vy,
    grounded: start.grounded && !jumps,
    time: 0,
  };
}

/** A move under way: the body, and what it has done so far. */
interface Run {
  body: Body;
  plan: MovePlan;
  /** It leaves the ground: the stick is held until it lands. */
  flight: boolean;
  /** Ground touched before this is not the landing: a headbutt is still to come. */
  landsAfter: number;
  landed: boolean;
}

const isSteering = ({ body, plan, flight, landed }: Run): boolean =>
  flight ? !landed : body.time < plan.walkSeconds;

/** One step of the move. */
function advance(run: Run, steering: boolean, world: ForecastWorld): void {
  const { body, plan } = run;
  if (!dive(body, plan, world)) {
    accelerate(body, steering ? plan.moveX : 0, world);
    if (body.grounded) walk(body, world);
    else fall(body, plan, world);
  }
  body.time += DT;
  if (body.grounded && body.time > run.landsAfter) run.landed = true;
}

const isResting = (body: Body): boolean => body.grounded && Math.abs(body.vx) < REST_SPEED;

function startRun(start: ForecastStart, plan: MovePlan, world: ForecastWorld): Run {
  return {
    body: launch(start, plan),
    plan,
    flight: plan.jumpSpeed > 0 || plan.dive !== null || !start.grounded,
    landsAfter: plan.dive ? plan.dive.after + world.tunables.dive.windupSeconds + DT : 0,
    landed: false,
  };
}

/** Runs `plan` from `start` until the blob stands still again, falls out, or time runs out. */
export function forecastMove(
  start: ForecastStart,
  plan: MovePlan,
  at: { world: ForecastWorld; watch: Vec2 }
): Forecast {
  const { world, watch } = at;
  const half = world.tunables.player.height / 2;
  const run = startRun(start, plan, world);
  const { body } = run;
  let seconds = 0;
  let nearest = { distance: Infinity, atSeconds: 0 };
  let steering = true;
  while (body.time < MAX_SECONDS && !isOut(body, world.killZone)) {
    const distance = Math.hypot(body.x - watch.x, body.y - half - watch.y);
    if (distance < nearest.distance) nearest = { distance, atSeconds: body.time };
    steering = isSteering(run);
    if (steering) seconds = body.time;
    advance(run, steering, world);
    if (!steering && isResting(body)) break;
  }
  return { x: body.x, y: body.y, lethal: !body.grounded, seconds, nearest };
}
