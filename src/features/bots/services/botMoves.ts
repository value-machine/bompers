import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import { fromBody, isUpright, toBody } from "@/shared/utils/localDown";
import { isCarried } from "@/shared/utils/streamRide";
import { gripBelow, turnTerrain } from "@/features/turned-terrain/api/turnedTerrainApi";
import { burningGroundNear, isBurning } from "@/features/blob-fire/api/blobFireApi";
import { chillSlow } from "@/features/ice/api/iceApi";
import { magnetDirection } from "@/features/dive/api/diveApi";
import type { PlayerState } from "@/features/player/api/playerApi";
import {
  FULL_JUMP_HOLD,
  NEAR_MISS_COST,
  STILL,
  aimedOn,
  TOUCH_DISTANCE,
  airDivePlans,
  airPlans,
  CLIMB_BELOW_RISE,
  climbOnPlans,
  diveDirection,
  forecastMove,
  hasPlanets,
  pullAt,
  groundDivePlans,
  landingBelow,
  jumpPlans,
  sinkPlans,
  partsNear,
  staticTerrain,
  travelSeconds,
  wallJumpPlans,
  type Forecast,
  type ForecastStart,
  type ForecastWorld,
  type MovePlan,
  type PlanChoice,
  type Route,
} from "@/features/way-finding/api/wayFindingApi";
import type { BotSelf, BotView } from "@/features/bots/services/botView";
import type { BotThought } from "@/features/bots/services/botMemory";
import type { BotGoal, BotMove, BotProfile } from "@/features/bots/types/bots.types";

/**
 * How a bot picks its next move: each move a player could make now, forecast on the live terrain,
 * and the one that leaves it the shortest way to its goal wins. A move that ends off the map
 * loses to any that does not, so edges, gaps and blown-out holes need no rules of their own.
 */

/** The stick is held a little past the next decision, so a run never stutters. */
const WALK_MARGIN = 0.06;
/** Extra seconds for standing about, and on a detour. */
const IDLE_COST = 0.1;
/** On slippery ground a start gains little at first: standing about must cost more than starting. */
const IDLE_SLIPPERY_COST = 0.4;
const IDLE_DETOUR_COST = 2;
/** Ground with less grip than this is slippery (ice has about 0.1, others 1). */
const SLIPPERY_GRIP = 0.5;
/** Seconds a bad landing counts for. */
const FIRE_COST = 2;
const BOMB_COST = 3;
/** A bomb that goes off later than this it can still walk away from. */
const BOMB_NOTICE = 1.2;
const CRUSH_COST = 5;
/** Starting a headbutt blows a blob's flames off: worth this much while burning. */
const DOUSE_WORTH = 3;
const LETHAL_COST = 1000;
/** Of moves that are all lethal, the one toward the goal is a little better. */
const LETHAL_CROW_SHARE = 0.05;
/** Ending close to a pickup without touching it is not there yet. */
const MISSED_PICKUP_COST = 0.5;
/** Without a known way it goes as the crow flies, but any known way is better. */
export const NO_WAY_COST = 8;
/** Closer than this it may stand still. */
const ARRIVED = 20;
/** What it has begun it finishes unless something else is this much better. */
const CARRY_ON_WORTH = 0.15;
/** Moving parts matter to a move this far away. */
const PART_RANGE = 420;
/** A headbutt this soon is pressed before the next decision. */
const AT_ONCE = 0.1;
/** With moving parts about, it looks this many seconds past a landing before it calls the place safe. */
const PART_LOOKAHEAD = 1.4;

/** Sim steps it takes to weigh its choices, an equal share in each; more where a forecast costs more. */
const WEIGHING_STEPS = { plain: 4, planets: 6 } as const;

export const thinkingSteps = ({ tunables }: BotView): number =>
  hasPlanets(tunables.world) ? WEIGHING_STEPS.planets : WEIGHING_STEPS.plain;

/** The goal key of a detour. */
export const DETOUR_KEY = "detour";

/** Seconds until a headbutt could start in the air (0 = now); null while it is used up. */
export function diveReadyIn(view: BotView, player: PlayerState): number | null {
  const motion = view.dive.motions[player.id];
  if (!motion) return 0;
  const { travelSeconds: flight, recoverySeconds } = view.tunables.dive;
  const phaseLeft = motion.phase === "idle" ? 0 : motion.phaseDuration - motion.phaseSeconds;
  const toCome = {
    idle: 0,
    recovery: 0,
    travel: recoverySeconds,
    windup: flight + recoverySeconds,
  };
  if (!motion.charged && !player.grounded) return null;
  const locks = Math.max(motion.stagger, player.rollLockSeconds, phaseLeft + toCome[motion.phase]);
  return player.grounded ? locks : Math.max(locks, motion.cooldown);
}

/** True when a headbutt press would start now. */
export const canDive = (view: BotView, player: PlayerState): boolean =>
  diveReadyIn(view, player) === 0;

/** The headbutt it is in the middle of, as a forecast continues it; null when it is in none. */
function diveUnderWay(view: BotView, player: PlayerState): MovePlan["dive"] {
  const motion = view.dive.motions[player.id];
  if (!motion || motion.phase === "idle") return null;
  const { windupSeconds, travelSeconds: flight } = view.tunables.dive;
  const before = { windup: 0, travel: windupSeconds, recovery: windupSeconds + flight };
  const direction = { x: motion.dirX, y: motion.dirY };
  return { after: -(before[motion.phase] + motion.phaseSeconds), direction };
}

function groundMoves(view: BotView, self: BotSelf, at: Moment): PlanChoice[] {
  const { player, fighter } = self;
  const walkSeconds = at.profile.decisionSeconds + WALK_MARGIN;
  const moves: PlanChoice[] = [
    { plan: STILL, effort: 0 },
    ...[-1, 1].map((moveX) => ({
      plan: { ...STILL, moveX, walkSeconds },
      // A turn on slippery ground throws away the little speed it has.
      effort: at.world.grip < SLIPPERY_GRIP && moveX === at.move.moveX ? -CARRY_ON_WORTH : 0,
    })),
  ];
  const dive = canDive(view, player);
  if (dive && !fighter.weapon) moves.push(...aimedOn(player.down, groundDivePlans));
  // A jump needs a fresh press; a button still down from the last one waits for the next decision.
  if (player.prevJump || player.jumpLocked) return moves;
  moves.push(...jumpPlans(player, { tunables: view.tunables, resets: at.world.resets, dive }));
  return moves;
}

/** The rest of the move it is in: its stick, and the headbutt it still has to press. */
function carryOn(view: BotView, move: BotMove): PlanChoice[] {
  if (!move.dive || move.dive.at < view.timeSeconds) return [];
  const { direction, at } = move.dive;
  const dive = { direction, after: at - view.timeSeconds };
  return [{ plan: { ...STILL, moveX: move.moveX, dive }, effort: -CARRY_ON_WORTH }];
}

function airMoves(view: BotView, self: BotSelf, at: Moment): PlanChoice[] {
  const { player } = self;
  const underWay = diveUnderWay(view, player);
  // In a stream there is no wall to climb, but there is a way down through it.
  const others = isCarried(player) ? sinkPlans : climbOnPlans;
  const steers = [...airPlans, ...others].map(({ plan, effort }) => ({
    plan: { ...plan, dive: underWay },
    effort,
  }));
  const moves: PlanChoice[] = [...steers, ...carryOn(view, at.move)];
  const { resets } = at.world;
  // Just off an edge, or resting on a ball or kart: a jump still counts.
  const mayJump = player.coyoteTimer > 0 && !player.prevJump && !player.jumpLocked;
  if (mayJump) moves.push(...jumpPlans(player, { tunables: view.tunables, resets, dive: false }));
  if (player.wallDir !== 0 && !player.jumpLocked) {
    moves.push(...wallJumpPlans(player.wallDir, view.tunables));
  }
  const readyIn = diveReadyIn(view, player);
  if (readyIn !== null && !underWay) {
    moves.push(...aimedOn(player.down, airDivePlans(readyIn)));
  }
  return moves;
}

const anyFire = (view: BotView): boolean =>
  view.fire.grounds.some((ground) => ground.litHead < ground.lit.length);

/** Where a falling bomb goes off if nobody touches it, and in how many seconds. */
interface Impact extends Vec2 {
  /** Which way it falls. */
  down: Vec2;
  inSeconds: number;
}

/** Everyone sees a bomb fall and its landing ring: where each one will go off. */
function impactsOf({ bombs, tunables, arena, killZone }: BotView): Impact[] {
  const { world } = tunables;
  const { gravity } = world;
  const isRound = hasPlanets(world);
  return (bombs?.list ?? []).map(({ x, y, vy }) => {
    const at = landingBelow(arena.terrain, { x, y }, world) ?? { x, y: killZone.y + killZone.h };
    const down = isRound ? pullAt(world, at) : { x: 0, y: 1 };
    const fall = isRound ? Math.hypot(at.x - x, at.y - y) : Math.max(0, at.y - y);
    return {
      x: at.x,
      y: at.y,
      down,
      inSeconds: (Math.sqrt(vy * vy + 2 * gravity * fall) - vy) / gravity,
    };
  });
}

/** A blob at `centre` would be caught when the bomb goes off, or be what it falls on. */
function isCaught(bomb: Impact, centre: Vec2, tunables: GameTunables): boolean {
  const { width } = tunables.player;
  const reach = tunables.bombs.power * tunables.combat.blast.reachPerPower + width;
  const by = toBody(bomb.down, { x: centre.x - bomb.x, y: centre.y - bomb.y });
  const isUnder = by.y < 0 && Math.abs(by.x) < width / 2 + tunables.bombs.size;
  return isUnder || Math.hypot(bomb.x - centre.x, bomb.y - centre.y) < reach;
}

/** The body's middle where a move ended. */
const centreOf = ({ x, y, down }: Forecast, { player }: GameTunables): Vec2 => ({
  x: x - down.x * (player.height / 2),
  y: y - down.y * (player.height / 2),
});

/** Extra cost of ending at `end`: burning ground, or where a bomb is about to go off. */
function dangerAt({ view, impacts }: Scoring, end: Forecast): number {
  const { terrain } = view.arena;
  const { width } = view.tunables.player;
  const centre = centreOf(end, view.tunables);
  const reach = width / 2 + terrain.cellSize * 2;
  const near = { world: centre, reach, now: view.timeSeconds };
  const burning = anyFire(view) && burningGroundNear(view.fire, terrain, near) !== null;
  const bombed = impacts.some(
    (bomb) => bomb.inSeconds < BOMB_NOTICE && isCaught(bomb, centre, view.tunables)
  );
  return (burning ? FIRE_COST : 0) + (bombed ? BOMB_COST : 0);
}

/** What a bot goes by when it picks a move. */
interface Scoring {
  view: BotView;
  self: BotSelf;
  goal: BotGoal;
  route: Route;
  impacts: readonly Impact[];
  /** It stands on ice, or on ground a freeze ray froze. */
  isSlippery: boolean;
}

/** The moment of the choice: how it plays, what it is doing, and what it runs through. */
interface Moment {
  profile: BotProfile;
  move: BotMove;
  world: ForecastWorld;
}

/** Seconds a landing's dangers and gains weigh. */
function toll({ plan }: PlanChoice, end: Forecast, scoring: Scoring): number {
  const { view, self } = scoring;
  const douses = plan.dive !== null && isBurning(view.blobFire, self.player);
  const risk = (end.crushedLater ? CRUSH_COST : 0) + (end.nearMiss ? NEAR_MISS_COST : 0);
  return dangerAt(scoring, end) + risk - (douses ? DOUSE_WORTH : 0);
}

/** How far along the ground a point is from where a move ended. */
const asideOf = (end: Forecast, { x, y }: Vec2): number =>
  toBody(end.down, { x: x - end.x, y: y - end.y }).x;

/** Extra seconds for standing about short of the goal. */
function idleCost({ plan }: PlanChoice, end: Forecast, scoring: Scoring): number {
  const { goal, self, isSlippery } = scoring;
  const isIdle = self.player.grounded && plan.moveX === 0 && plan.jumpSpeed === 0 && !plan.dive;
  if (!isIdle || Math.abs(asideOf(end, goal.at)) <= ARRIVED) return 0;
  // A detour is there to get it moving: standing where it got nowhere is the one thing not to do.
  if (goal.key === DETOUR_KEY) return IDLE_DETOUR_COST;
  return isSlippery ? IDLE_SLIPPERY_COST : IDLE_COST;
}

function costOf(choice: PlanChoice, end: Forecast, scoring: Scoring): number {
  const { view, goal, route } = scoring;
  const crow = travelSeconds(centreOf(end, view.tunables), goal.at, view.tunables);
  // Nothing survives: the move that stays up longest leaves the most time for another way out.
  if (end.lethal) return LETHAL_COST - end.seconds + crow * LETHAL_CROW_SHARE;
  const base = choice.effort + toll(choice, end, scoring);
  if (goal.touch && end.nearest.distance < TOUCH_DISTANCE) return base + end.nearest.atSeconds;
  const left = route.after(end) ?? crow + NO_WAY_COST;
  const missed = goal.touch ? MISSED_PICKUP_COST : 0;
  return base + end.seconds + left + missed + idleCost(choice, end, scoring);
}

export function forecastWorld(
  view: BotView,
  player: PlayerState,
  startsAt = view.timeSeconds
): ForecastWorld {
  const { terrain } = view.arena;
  const { x: feetX, y: feetY, width, down } = player;
  const feet = { x: feetX - width / 2, y: feetY, w: width };
  const pivot = { x: feetX, y: feetY };
  const ground = isUpright(down) ? terrain : turnTerrain(terrain, { pivot, down });
  return {
    terrain: staticTerrain(terrain),
    killZone: view.killZone,
    tunables: view.tunables,
    grip: player.grounded ? gripBelow(ground, feet) : 1,
    chill: chillSlow(view.ice, player, view.tunables),
    parts: partsNear(terrain.movers, player, PART_RANGE),
    safeFor: PART_LOOKAHEAD,
    poses: { startsAt, steps: [] },
    resets: view.fixedPickups
      .filter(({ itemId, respawnTimer }) => itemId === "dive-reset" && respawnTimer <= 0)
      .map(({ pointIndex, x, y }) => ({ id: pointIndex, x, y })),
  };
}

/**
 * Where a headbutt aimed along `aim` really goes: the game snaps it, and bends it toward where a
 * rival near its line is going to be (the dive's aim magnet). Up at a falling rival may turn into
 * straight off the island.
 */
function launchDirection(view: BotView, player: PlayerState, aim: Vec2): Vec2 {
  const inPlay = view.players.filter(
    ({ id }) => view.combat.fighters.get(id)?.eliminated === false
  );
  return magnetDirection({
    dasher: { ...player, aimX: aim.x, aimY: aim.y },
    snapped: diveDirection(aim),
    players: inPlay,
    tunables: view.tunables,
  });
}

/** A headbutt pressed right away flies as the game bends it; one later on is weighed again. */
function asLaunched(plan: MovePlan, view: BotView, player: PlayerState): MovePlan {
  if (!plan.dive || plan.dive.after < 0 || plan.dive.after > AT_ONCE) return plan;
  const { after, direction } = plan.dive;
  return { ...plan, dive: { after, direction: launchDirection(view, player, direction) } };
}

function forecastStart(view: BotView, player: PlayerState): ForecastStart {
  const { x, y, down, grounded } = player;
  const v = toBody(down, { x: player.vx, y: player.vy });
  const diveSpent = diveReadyIn(view, player) === null;
  const carried = isCarried(player);
  return { x, y, down, vx: v.x, vy: v.y, grounded, diveSpent, carried };
}

const moveOf = (plan: MovePlan, now: number, player: PlayerState): BotMove => {
  const isAhead = plan.dive !== null && plan.dive.after >= 0;
  return {
    moveX: plan.moveX,
    jumpUntil: plan.jumpSpeed > 0 ? now + plan.jumpHold : 0,
    freshJump: plan.jumpSpeed > 0 && player.prevJump,
    dive: isAhead ? { direction: plan.dive!.direction, at: now + plan.dive!.after } : null,
    climbs: plan.climbs,
    sinks: plan.sinks,
  };
};

/** The same around a planet: along its own ground, or pulled toward it. */
function carriedRound(
  view: BotView,
  player: PlayerState,
  { start, seconds }: { start: ForecastStart; seconds: number }
): ForecastStart {
  const { down } = player;
  const isPulled = !start.grounded && !start.carried && !diveUnderWay(view, player);
  const gain = isPulled ? down.strength * seconds : 0;
  const fall = start.grounded ? 0 : (start.vy + gain / 2) * seconds;
  const by = fromBody(down, { x: start.vx * seconds, y: fall });
  return { ...start, x: start.x + by.x, y: start.y + by.y, vy: start.vy + gain };
}

/** Where its body will be `seconds` from now, if it goes on as it is. */
function carriedOn(view: BotView, player: PlayerState, seconds: number): ForecastStart {
  const start = forecastStart(view, player);
  if (!isUpright(player.down)) return carriedRound(view, player, { start, seconds });
  const x = start.x + start.vx * seconds;
  if (start.carried) return { ...start, x, y: start.y + start.vy * seconds };
  if (start.grounded || diveUnderWay(view, player)) return { ...start, x };
  const { gravity } = view.tunables.world;
  const y = start.y + start.vy * seconds + (gravity * seconds * seconds) / 2;
  return { ...start, x, y, vy: start.vy + gravity * seconds };
}

/** Every move it could make from here, to be weighed over the next steps (`think`). */
export function startThinking(
  view: BotView,
  self: BotSelf,
  mind: { profile: BotProfile; move: BotMove; heading: BotGoal }
): BotThought {
  const { player } = self;
  const at = { ...mind, world: forecastWorld(view, player) };
  // It weighs them from where it will be once it has chosen.
  const startsNow = !hasPlanets(view.tunables.world);
  const later = (thinkingSteps(view) - (startsNow ? 1 : 0)) / view.tunables.sim.stepHz;
  return {
    at: view.timeSeconds + later,
    start: carriedOn(view, player, later),
    heading: mind.heading,
    choices: player.grounded ? groundMoves(view, self, at) : airMoves(view, self, at),
    weighed: 0,
    best: { index: 0, cost: Infinity },
  };
}

/** Weighs this step's share of the choices: the same number each step, whatever they cost. */
export function think(
  thought: BotThought,
  { view, self, route }: Pick<Scoring, "view" | "self" | "route">
): BotThought {
  const { start, choices, heading, weighed } = thought;
  const world = forecastWorld(view, self.player, thought.at);
  const isSlippery = world.grip < SLIPPERY_GRIP;
  const scoring = { view, self, route, goal: heading, impacts: impactsOf(view), isSlippery };
  const share = Math.ceil(choices.length / thinkingSteps(view));
  let { best } = thought;
  choices.slice(weighed, weighed + share).forEach((choice, i) => {
    const end = forecastMove(start, asLaunched(choice.plan, view, self.player), {
      world,
      watch: heading.at,
    });
    const cost = costOf(choice, end, scoring);
    if (cost < best.cost) best = { index: weighed + i, cost };
  });
  return { ...thought, weighed: weighed + share, best };
}

/** The move it settled on, or null when it has landed or left the ground since it began. */
export function chosenMove(thought: BotThought, player: PlayerState): BotMove | null {
  const { plan } = thought.choices[thought.best.index]!;
  const isLate = plan.jumpSpeed > 0 && player.grounded !== thought.start.grounded;
  return isLate ? null : moveOf(plan, thought.at, player);
}

/** The jump off the wall it touches, up a shaft it climbs; null while it still rises fast. */
export function climbOn(view: BotView, player: PlayerState, move: BotMove): BotMove | null {
  const isReady = player.wallDir !== 0 && !player.jumpLocked && player.vy > -CLIMB_BELOW_RISE;
  if (!move.climbs || player.grounded || !isReady || player.wallDir === 0) return null;
  const climb = wallJumpPlans(player.wallDir, view.tunables).find(
    ({ plan }) => plan.climbs === move.climbs
  );
  return climb ? moveOf(climb.plan, view.timeSeconds, player) : null;
}

/** On the ground, just off it, or resting on a ball or kart. */
export const canJump = (player: PlayerState): boolean => player.grounded || player.coyoteTimer > 0;

/**
 * The jump over something the forecast does not know (a ball, a kart, another blob), or null when
 * that jump would end off the map or a jump needs the button let go first.
 */
export function jumpOver(view: BotView, player: PlayerState, moveX: number): BotMove | null {
  if (!canJump(player) || player.prevJump || player.jumpLocked) return null;
  const { jumpSpeed } = view.tunables.player;
  const plan = { ...STILL, moveX, jumpSpeed, jumpHold: FULL_JUMP_HOLD };
  const at = { world: forecastWorld(view, player), watch: player };
  if (forecastMove(forecastStart(view, player), plan, at).lethal) return null;
  return moveOf(plan, view.timeSeconds, player);
}

/** A headbutt at a rival keeps this far from the edge its forecast needs, world units. */
const DIVE_MARGIN = 60;

/** True when a headbutt from here along `aim` could end off the map, even when it steers back. */
export function diveIsLethal(view: BotView, player: PlayerState, aim: Vec2): boolean {
  const direction = launchDirection(view, player, aim);
  const back = -Math.sign(toBody(player.down, direction).x);
  const plan = { ...STILL, moveX: back, dive: { after: 0, direction } };
  const at = { world: forecastWorld(view, player), watch: aim };
  const start = forecastStart(view, player);
  return [0, -back * DIVE_MARGIN].some((further) => {
    const by = fromBody(player.down, { x: further, y: 0 });
    return forecastMove({ ...start, x: start.x + by.x, y: start.y + by.y }, plan, at).lethal;
  });
}
