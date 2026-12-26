import type { Rect, Vec2 } from "@/shared/types/gameGeometry.types";
import { fallSpeed } from "@/shared/utils/dropMotion";
import { fromBody, isUpright, toBody } from "@/shared/utils/localDown";
import { flowOf, grabShare, streamAt } from "@/shared/utils/streams";
import { UPRIGHT, distanceToDrain, hasPlanets } from "@/features/way-finding/services/planetGround";
import {
  DT,
  downOf,
  enterFrame,
  leaveFrame,
  middleOf,
  blockedSide,
  feetOn,
  solidAt,
  type Body,
  type ForecastWorld,
  type Run,
} from "@/features/way-finding/services/forecastRun";
import {
  findClose,
  footingOf,
  isOnTheWay,
  leavePart,
  moveParts,
  partUnder,
  posesAt,
} from "@/features/way-finding/services/partForecast";
import type {
  Footing,
  Forecast,
  ForecastStart,
  MovePlan,
} from "@/features/way-finding/types/wayFinding.types";

/**
 * Where a move would end: a coarse blob run forward over the live terrain. It is a bot's guess,
 * like a player's feel for a jump, not a second controller: it knows running, jumping, falling,
 * wall jumps, a headbutt's straight flight, headbutt resets, walls, slopes and where moving parts
 * will be, and nothing about blobs, balls or rolls. It reads the terrain as it is now, so a
 * blown-out hole is an edge like any other. Around planets each step is made as the body itself
 * sees it (`enterFrame`), so everything here is told for a body that stands upright.
 * Second copy (code-style F2) of the controller's running and falling in
 * `features/player/services/playerController.ts`, on purpose coarse: never move a real blob with it.
 */

const MAX_SECONDS = 4;

/** Highest step a walk climbs per forecast step, and how far down it stays on a slope. */
const STEP_UP = 12;

const STEP_DOWN = 10;

/** Slower than this counts as standing. */
const REST_SPEED = 25;

/** A pickup counts as touched when the body centre passes this close. */
export const TOUCH_DISTANCE = 24;

/** A climbing blob jumps off the wall once it rises slower than this. */
export const CLIMB_BELOW_RISE = 260;

const MAX_CLIMBS = 8;

/** Getting past a drain's hole by less than this is luck, world units. */
const DRAIN_MARGIN = 40;

/** A headbutt off the ground that points into round ground by less (sine) goes along it, as in the game. */
const SKIM_SIN = 0.5;

/** Share of its steering a blob has: little while it recovers from a headbutt. */
function steering({ body, plan, world }: Run): number {
  if (!plan.dive) return 1;
  const { windupSeconds, travelSeconds, recoverySeconds, recoverySteerScale } = world.tunables.dive;
  const since = body.time - plan.dive.after - windupSeconds - travelSeconds;
  return since >= 0 && since < recoverySeconds ? recoverySteerScale : 1;
}

/** How hard it is pulled where it is. */
const gravityOf = ({ frame, world }: Run): number =>
  frame?.down.strength ?? world.tunables.world.gravity;

function accelerate(run: Run, moveX: number): void {
  const { body, world } = run;
  const p = world.tunables.player;
  const target = moveX * p.runSpeed * (1 - world.chill);
  const reversing = target !== 0 && body.vx * target < 0;
  // In the air it steers as strongly as it is pulled there.
  const pullShare = body.grounded ? 1 : gravityOf(run) / world.tunables.world.gravity;
  const push = body.grounded ? p.groundAccel : p.airAccel;
  const brake = body.grounded ? p.groundDecel : p.airDecel;
  const rate = target === 0 ? brake : (reversing ? p.turnAccel : push) * pullShare;
  const change = rate * (body.grounded ? world.grip : steering(run)) * DT;
  body.vx += Math.max(-change, Math.min(change, target - body.vx));
}

/** Height of the ground at `x` within a step down of `y`, or null. */
function groundNear(run: Run, x: number, y: number): number | null {
  for (let down = 0; down <= STEP_DOWN; down += 2) {
    if (feetOn(run, x, y + down)) return y + down;
  }
  return null;
}

/** One step along the ground: up and down slopes, stopped by walls, into the air past an edge. */
function walk(run: Run): void {
  const { body } = run;
  const x = body.x + body.vx * DT;
  let y = body.y;
  while (y > body.y - STEP_UP && feetOn(run, x, y - 1)) y -= 2;
  if (feetOn(run, x, y - 1) || blockedSide(run, x, y) !== 0) {
    body.vx = 0;
    return;
  }
  const ground = groundNear(run, x, y);
  Object.assign(body, { x, y: ground ?? y });
  if (ground !== null) return;
  body.vy = 0;
  body.grounded = false;
  leavePart(run);
}

/** A wall met in the air: a climb jumps off it, anything else stops there. */
function meetWall({ body, plan, world }: Run, side: -1 | 1): void {
  body.vx = 0;
  if (!plan.climbs || body.climbs >= MAX_CLIMBS || body.vy < -CLIMB_BELOW_RISE) return;
  const { wallJumpSpeedX, wallJumpSpeedY, wallJumpControlLock } = world.tunables.player;
  body.vx = -side * wallJumpSpeedX;
  body.vy = -wallJumpSpeedY;
  body.moveX = -side;
  body.climbs += 1;
  body.turnsAt = plan.climbs === "back" ? body.time + wallJumpControlLock : Infinity;
}

/** Sideways through the air by `dx`; false when a wall stops it. */
function drift(run: Run, dx: number): boolean {
  const { body } = run;
  if (body.vx === 0) return false;
  const x = body.x + dx;
  const side = blockedSide(run, x, body.y);
  if (side === 0) body.x = x;
  else meetWall(run, side);
  return side === 0;
}

/** Up or down through the air by `dy`; false when a ceiling or the ground stops it. */
function rise(run: Run, dy: number): boolean {
  const { body, world } = run;
  const y = body.y + dy;
  if (dy < 0 && solidAt(run, body.x, y - world.tunables.player.height)) {
    body.vy = Math.max(0, body.vy);
    return false;
  }
  // Level flight just above the ground (a headbutt) is not a landing.
  if (dy > 0 && feetOn(run, body.x, y)) {
    body.grounded = true;
    body.vy = 0;
    return false;
  }
  body.y = y;
  return true;
}

/** One step through the air: walls stop it sideways, ceilings upward, ground lands it. */
function fly(run: Run): void {
  const { body, frame } = run;
  if (frame?.isClear) {
    body.x += body.vx * DT;
    body.y += body.vy * DT;
    return;
  }
  const by = { x: body.vx * DT, y: body.vy * DT };
  const parts = Math.max(1, Math.ceil(Math.max(Math.abs(by.x), Math.abs(by.y)) / 6));
  let isFree = true;
  for (let i = 0; i < parts; i += 1) {
    isFree = isFree && drift(run, by.x / parts);
    if (!rise(run, by.y / parts)) return;
  }
}

function fall(run: Run): void {
  const { body, plan, world } = run;
  const cutsNow = Math.abs(body.time - plan.jumpHold) < DT / 2;
  if (body.vy < 0 && plan.jumpSpeed > 0 && body.climbs === 0 && cutsNow) {
    body.vy *= world.tunables.player.jumpCutMultiplier;
  }
  const { maxFallSpeed } = world.tunables.world;
  const gravity = gravityOf(run) * (1 + world.chill);
  body.vy = fallSpeed(body.vy, { gravity, maxFallSpeed }, DT);
  fly(run);
}

/** The world direction a headbutt that starts now flies in. */
function diveWayOf(run: Run, aim: Vec2): Vec2 {
  const down = downOf(run);
  if (!run.body.grounded || isUpright(down)) return aim;
  const { x, y } = toBody(down, aim);
  return y > 0 && y < SKIM_SIN ? fromBody(down, { x: Math.sign(x), y: 0 }) : aim;
}

/** The headbutt's straight flight: true while it owns the body. */
function dive(run: Run): boolean {
  const { body, plan, world } = run;
  if (!plan.dive) return false;
  const d = world.tunables.dive;
  const since = body.time - plan.dive.after;
  if (since < 0 || since >= d.windupSeconds + d.travelSeconds) return false;
  run.diveSpent = true;
  run.diveWay ??= diveWayOf(run, plan.dive.direction);
  if (since < d.windupSeconds) return true;
  const { x, y } = toBody(downOf(run), run.diveWay);
  const speed = { vx: x * d.launchSpeed, vy: y * d.launchSpeed };
  Object.assign(body, speed, { grounded: false, riding: -1 });
  fly(run);
  // It leaves the flight at a share of its speed; a wall or the ground already stopped it.
  body.vx = Math.sign(body.vx) * Math.min(Math.abs(body.vx), d.launchSpeed * d.exitSpeedScale);
  body.vy *= d.exitSpeedScale;
  return !body.grounded;
}

const isOut = (body: Body, zone: Rect): boolean =>
  body.y > zone.y + zone.h || body.x < zone.x || body.x > zone.x + zone.w;

const isSteering = ({ body, plan, flight, landed }: Run): boolean =>
  flight ? !landed : body.time < plan.walkSeconds;

/** A spent headbutt comes back on a reset, usable once the headbutt under way is over. */
function touchReset(run: Run): void {
  const { body, plan, world } = run;
  if (body.grounded) run.diveSpent = false;
  if (!run.diveSpent || run.reset) return;
  const middle = middleOf(run);
  const hit = world.resets.find(
    ({ x, y }) => Math.hypot(middle.x - x, middle.y - y) < TOUCH_DISTANCE
  );
  if (!hit) return;
  const { windupSeconds, travelSeconds, recoverySeconds } = world.tunables.dive;
  const diveEnds = plan.dive
    ? plan.dive.after + windupSeconds + travelSeconds + recoverySeconds
    : 0;
  run.reset = { id: hit.id, readyAt: Math.max(body.time, diveEnds) };
}

/** Carried this long, the blob is on its way: the forecast ends as a ride. */
const RIDE_SECONDS = 0.25;

/** The step in a stream (planet-decor D8), as `carryBlob` makes it; false when none carries it. */
function ride(run: Run, middle: Vec2, moveX: number): boolean {
  const { body, plan } = run;
  const { world } = run.world.tunables;
  const isFree = body.grounded || plan.sinks === true || body.time < run.releasedUntil;
  const pull = isFree ? null : streamAt(world, middle);
  if (!pull) {
    run.carriedFor = 0;
    return false;
  }
  run.carriedFor += DT;
  run.diveSpent = false;
  const flow = toBody(downOf(run), flowOf(pull, world));
  const share = grabShare(pull.grip, world, DT);
  body.vx += (flow.x + moveX * world.stream.swimSpeed - body.vx) * share;
  body.vy += (flow.y - body.vy) * share + gravityOf(run) * (1 - pull.grip) * DT;
  fly(run);
  return true;
}

/** Runs, falls, flies or floats on for one step; `middle` is where its body is in the world. */
function moveBody(run: Run, steers: boolean, middle: Vec2): void {
  if (dive(run)) return;
  if (run.world.tunables.world.streams && ride(run, middle, steers ? run.body.moveX : 0)) return;
  accelerate(run, steers ? run.body.moveX : 0);
  if (run.body.grounded) walk(run);
  else fall(run);
}

/** The step around planets, and how near a drain it came. */
function moveAroundPlanets(run: Run, steers: boolean): void {
  const middle = middleOf(run);
  enterFrame(run);
  moveBody(run, steers, middle);
  leaveFrame(run);
  const gap = distanceToDrain(run.world.tunables.world, middleOf(run));
  run.drained ||= gap < 0;
  run.nearDrain ||= gap < DRAIN_MARGIN;
}

/** One step of the move. */
function advance(run: Run, steers: boolean): void {
  const { body } = run;
  moveParts(run);
  if (body.time >= body.turnsAt) {
    body.moveX = -body.moveX;
    body.turnsAt = Infinity;
  }
  if (hasPlanets(run.world.tunables.world)) moveAroundPlanets(run, steers);
  else moveBody(run, steers, middleOf(run));
  body.time += DT;
  if (body.grounded && body.time > run.landsAfter && !run.landed) {
    run.landed = true;
    run.landing = { x: body.x, y: body.y };
  }
  if (run.world.resets.length > 0) touchReset(run);
}

const startDown = ({ down = UPRIGHT }: ForecastStart): Vec2 => down;

function startRun(start: ForecastStart, plan: MovePlan, world: ForecastWorld): Run {
  const poses = posesAt(world, 1);
  const run: Run = {
    body: {
      ...start,
      down: startDown(start),
      time: 0,
      moveX: plan.moveX,
      climbs: 0,
      turnsAt: Infinity,
      riding: -1,
    },
    frame: null,
    plan,
    world,
    poses,
    before: posesAt(world, 0),
    step: 1,
    close: [],
    flight: plan.jumpSpeed > 0 || plan.dive !== null || !start.grounded,
    landsAfter: plan.dive ? plan.dive.after + world.tunables.dive.windupSeconds + DT : 0,
    landed: false,
    landing: null,
    crushed: false,
    drained: false,
    nearDrain: false,
    diveWay: null,
    diveSpent: start.diveSpent ?? false,
    reset: null,
    carriedFor: 0,
    releasedUntil:
      start.carried && plan.jumpSpeed > 0 ? world.tunables.world.stream.releaseSeconds : 0,
  };
  const { body } = run;
  findClose(run);
  if (start.grounded && world.parts.length > 0) body.riding = partUnder(run, poses);
  if (plan.launchX !== null) {
    body.vx = plan.launchX;
    if (plan.climbs === "back") body.turnsAt = world.tunables.player.wallJumpControlLock;
  }
  if (plan.jumpSpeed > 0) {
    // The kick replaces the vertical speed; the part's own comes on top.
    body.vy = -plan.jumpSpeed;
    body.grounded = false;
    leavePart(run);
  }
  return run;
}

const isResting = (body: Body): boolean => body.grounded && Math.abs(body.vx) < REST_SPEED;

function widen(span: Forecast["span"], { x, y }: Vec2): void {
  if (x < span.minX) span.minX = x;
  if (x > span.maxX) span.maxX = x;
  if (y < span.minY) span.minY = y;
  if (y > span.maxY) span.maxY = y;
}

const startOf = ({ x, y, down, vx, vy, grounded }: Body): ForecastStart => ({
  x,
  y,
  down,
  vx,
  vy,
  grounded,
});

/** Ground must reach this far back toward where a flight came from, world units. */
const LANDING_MARGIN = 26;
/** How far below its landing the ground may lie there (a slope, a step). */
const LANDING_DROP = 40;

/** It got past a drain, or landed with nothing right behind it: the forecast is not that exact. */
function isNearMiss(run: Run, from: ForecastStart): boolean {
  // Round ground has no edge to miss.
  if (hasPlanets(run.world.tunables.world)) return run.nearDrain;
  const { body, flight, landing } = run;
  if (!flight || !landing || body.riding >= 0) return false;
  const way = Math.sign(landing.x - from.x);
  const back = landing.x - way * LANDING_MARGIN;
  // It came from there: a hop on the spot, or down a step it stood on.
  if (way === 0 || Math.abs(landing.x - from.x) < LANDING_MARGIN * 2) return false;
  for (let down = 0; down <= LANDING_DROP; down += 8) {
    if (solidAt(run, back, landing.y + 2 + down)) return false;
  }
  return true;
}

/** Where it came to rest; what happens after that only tells whether the place is safe. */
interface Rest extends Vec2 {
  footing: Footing | null;
  at: number;
}

const newRest = (run: Run): Rest => ({
  x: run.body.x,
  y: run.body.y,
  footing: footingOf(run),
  at: run.body.time,
});

/** It can headbutt on from the reset it touched, in the air. */
const goesOn = ({ body, reset }: Run): boolean =>
  reset !== null && !body.grounded && body.time >= reset.readyAt;

const isRiding = ({ carriedFor }: Run): boolean => carriedFor >= RIDE_SECONDS - DT / 2;

const isOver = (run: Run): boolean =>
  isRiding(run) ||
  run.body.time >= MAX_SECONDS ||
  run.crushed ||
  run.drained ||
  isOut(run.body, run.world.killZone) ||
  goesOn(run);

type Outcome = Pick<Forecast, "lethal" | "reset" | "footing" | "ride">;

function outcomeOf(run: Run, rest: Rest | null): Outcome {
  const { body } = run;
  if (rest) return { lethal: false, reset: null, footing: rest.footing, ride: null };
  if (isRiding(run)) return { lethal: false, reset: null, footing: null, ride: middleOf(run) };
  const reset =
    !run.crushed && !run.drained && goesOn(run)
      ? { id: run.reset!.id, state: { ...startOf(body), diveSpent: false } }
      : null;
  const lethal = run.crushed || run.drained || (!body.grounded && !reset);
  return { lethal, reset, footing: footingOf(run), ride: null };
}

/** One step of standing still. */
function wait(run: Run): void {
  moveParts(run);
  run.body.time += DT;
}

/** Runs the move to its end, telling `watch` of every step until it rests. */
function runOut(run: Run, watch: (body: Body, steers: boolean) => void): Rest | null {
  const { body, world } = run;
  let rest: Rest | null = null;
  while (!isOver(run)) {
    const steers = isSteering(run);
    if (!rest) watch(body, steers);
    // Standing still, only a moving part can still do something to it.
    if (rest && body.riding < 0) wait(run);
    else advance(run, steers);
    if (steers || !isResting(body)) continue;
    rest ??= newRest(run);
    if (body.time >= rest.at + world.safeFor || !isOnTheWay(run)) break;
  }
  return rest;
}

/**
 * Runs `plan` from `start` until the blob stands still again, can headbutt again out of a reset,
 * falls out, or time runs out.
 */
export function forecastMove(
  start: ForecastStart,
  plan: MovePlan,
  { world, watch }: { world: ForecastWorld; watch: Vec2 }
): Forecast {
  const run = startRun(start, plan, world);
  const span = { minX: start.x, minY: start.y, maxX: start.x, maxY: start.y };
  let seconds = 0;
  const nearest = { distance: Infinity, atSeconds: 0 };
  const rest = runOut(run, (body, steers) => {
    widen(span, body);
    if (steers) seconds = body.time;
    const middle = middleOf(run);
    const distance = Math.hypot(middle.x - watch.x, middle.y - watch.y);
    if (distance < nearest.distance) Object.assign(nearest, { distance, atSeconds: body.time });
  });
  widen(span, run.body);
  const { x, y } = rest ?? run.body;
  const { down } = run.body;
  const crushedLater = rest !== null && run.crushed;
  const nearMiss = isNearMiss(run, start);
  return { x, y, down, ...outcomeOf(run, rest), crushedLater, nearMiss, seconds, nearest, span };
}
