import type { Vec2 } from "@/shared/types/gameGeometry.types";
import { groundFrictionBelow } from "@/features/arena/api/arenaApi";
import { burningGroundNear, isBurning } from "@/features/blob-fire/api/blobFireApi";
import { chillSlow } from "@/features/ice/api/iceApi";
import { hurtCenter, type PlayerState } from "@/features/player/api/playerApi";
import type { BotSelf, BotView } from "@/features/bots/services/botView";
import {
  forecastMove,
  type Forecast,
  type ForecastWorld,
  type MovePlan,
} from "@/features/bots/services/moveForecast";
import type { BotGoal, BotMove, BotProfile } from "@/features/bots/types/bots.types";

/**
 * How a bot gets about: a handful of moves a player could make now, each forecast on the live
 * terrain, and the one that brings it to its goal soonest wins. A move that ends off the map
 * loses to any that does not, so edges, gaps and blown-out holes need no rules of their own.
 */

/** Longer than a jump's rise: held to the top. */
const FULL_JUMP_HOLD = 0.65;
const HOP_HOLD = 0.1;
/** A jump-and-headbutt starts the headbutt near the top of the jump. */
const JUMP_DIVE_AFTER = 0.55;
/** The stick is held a little past the next decision, so a run never stutters. */
const WALK_MARGIN = 0.06;

/** Extra seconds a move must save to be worth it. */
const COST = { idle: 0.1, idleDetour: 2, hop: 0.12, jump: 0.15, wallJump: 0.1, dive: 0.6 } as const;
/** Seconds a bad landing counts for. */
const FIRE_COST = 2;
const BOMB_COST = 3;
/** Starting a headbutt blows a blob's flames off: worth this much while burning. */
const DOUSE_WORTH = 3;
const LETHAL_COST = 1000;
/** Ending close to a pickup without touching it is not there yet. */
const MISSED_PICKUP_COST = 0.5;
/** Closer than this it may stand still. */
const ARRIVED = 20;
/** A pickup counts as touched when the body centre passes this close. */
const TOUCH_DISTANCE = 24;
/** Climbing and dropping speeds behind `travelSeconds`, units / s. */
const CLIMB_SPEED = 350;
const DROP_SPEED = 1500;

/** The goal key of a detour. */
export const DETOUR_KEY = "detour";

export interface MoveChoice {
  move: BotMove;
  /** Estimated seconds to the goal from where the move ends. */
  cost: number;
}

interface Candidate {
  plan: MovePlan;
  cost: number;
}

/** A rough "how long from here to there" as the crow runs and climbs. */
export function travelSeconds(from: Vec2, to: Vec2, runSpeed: number): number {
  const climb = from.y - to.y;
  return (
    Math.abs(to.x - from.x) / runSpeed + (climb > 0 ? climb / CLIMB_SPEED : -climb / DROP_SPEED)
  );
}

/** True when a headbutt press would start now. */
export function canDive(view: BotView, player: PlayerState): boolean {
  const motion = view.dive.motions[player.id];
  if (!motion) return true;
  if (motion.phase !== "idle" || motion.stagger > 0 || player.rollLockSeconds > 0) return false;
  return player.grounded || (motion.charged && motion.cooldown <= 0);
}

const still: MovePlan = {
  moveX: 0,
  jumpSpeed: 0,
  launchX: null,
  jumpHold: 0,
  dive: null,
  walkSeconds: 0,
};

const SIDES = [-1, 1] as const;
const DIAGONAL = Math.SQRT1_2;

const groundDives: readonly Candidate[] = SIDES.map((x) => ({
  plan: { ...still, moveX: x, dive: { after: 0, direction: { x, y: 0 } } },
  cost: COST.dive,
}));

/** Straight up or to a side: a full jump, a hop, and sideways a jump ending in a headbutt. */
function jumpMoves(jumpSpeed: number, mayDive: boolean): Candidate[] {
  return [-1, 0, 1].flatMap((moveX) => {
    const jump = { ...still, moveX, jumpSpeed, jumpHold: FULL_JUMP_HOLD };
    const moves: Candidate[] = [
      { plan: jump, cost: COST.jump },
      { plan: { ...jump, jumpHold: HOP_HOLD }, cost: COST.hop },
    ];
    if (moveX === 0 || !mayDive) return moves;
    const dive = { after: JUMP_DIVE_AFTER, direction: { x: moveX, y: 0 } };
    return [...moves, { plan: { ...jump, dive }, cost: COST.jump + COST.dive }];
  });
}

function groundMoves(view: BotView, self: BotSelf, profile: BotProfile): Candidate[] {
  const { player, fighter } = self;
  const walkSeconds = profile.decisionSeconds + WALK_MARGIN;
  const moves: Candidate[] = [
    { plan: still, cost: 0 },
    ...SIDES.map((moveX) => ({ plan: { ...still, moveX, walkSeconds }, cost: 0 })),
  ];
  const mayDive = canDive(view, player);
  if (mayDive && !fighter.weapon) moves.push(...groundDives);
  // A jump needs a fresh press; a button still down from the last one waits for the next decision.
  if (player.prevJump || player.jumpLocked) return moves;
  moves.push(...jumpMoves(view.tunables.player.jumpSpeed, mayDive));
  return moves;
}

const airDives: readonly Vec2[] = [
  { x: 0, y: -1 },
  ...SIDES.flatMap((x) => [
    { x, y: 0 },
    { x: x * DIAGONAL, y: -DIAGONAL },
  ]),
];

function airMoves(view: BotView, self: BotSelf): Candidate[] {
  const { player } = self;
  const p = view.tunables.player;
  const moves: Candidate[] = [-1, 0, 1].map((moveX) => ({ plan: { ...still, moveX }, cost: 0 }));
  // Just off an edge, or resting on a ball or kart: a jump still counts.
  const mayJump = player.coyoteTimer > 0 && !player.prevJump && !player.jumpLocked;
  if (mayJump) moves.push(...jumpMoves(p.jumpSpeed, false));
  if (player.wallDir !== 0 && !player.prevJump) {
    const away = -player.wallDir;
    const plan = { ...still, moveX: away, jumpSpeed: p.wallJumpSpeedY, jumpHold: FULL_JUMP_HOLD };
    moves.push({ plan: { ...plan, launchX: away * p.wallJumpSpeedX }, cost: COST.wallJump });
  }
  if (!canDive(view, player)) return moves;
  for (const direction of airDives) {
    const plan = { ...still, moveX: Math.sign(direction.x), dive: { after: 0, direction } };
    moves.push({ plan, cost: COST.dive });
  }
  return moves;
}

const anyFire = (view: BotView): boolean =>
  view.fire.grounds.some((ground) => ground.litHead < ground.lit.length);

/** Extra cost of ending at `end`: burning ground, or under a falling bomb. */
function dangerAt(view: BotView, end: Vec2): number {
  const { terrain } = view.arena;
  const { width, height } = view.tunables.player;
  const centre = { x: end.x, y: end.y - height / 2 };
  const reach = width / 2 + terrain.cellSize * 2;
  const near = { world: centre, reach, now: view.timeSeconds };
  const burning = anyFire(view) && burningGroundNear(view.fire, terrain, near) !== null;
  const blast = view.tunables.bombs.power * view.tunables.combat.blast.reachPerPower + width;
  const bombed = (view.bombs?.list ?? []).some(
    (bomb) => bomb.y < end.y && Math.abs(bomb.x - end.x) < blast
  );
  return (burning ? FIRE_COST : 0) + (bombed ? BOMB_COST : 0);
}

interface Scoring {
  view: BotView;
  self: BotSelf;
  goal: BotGoal;
}

function costOf(candidate: Candidate, end: Forecast, { view, self, goal }: Scoring): number {
  // Nothing survives: the move that stays up longest leaves the most time for another way out.
  if (end.lethal) return LETHAL_COST - end.seconds;
  const douses = candidate.plan.dive !== null && isBurning(view.blobFire, self.player);
  const base = candidate.cost + dangerAt(view, end) - (douses ? DOUSE_WORTH : 0);
  if (goal.touch && end.nearest.distance < TOUCH_DISTANCE) return base + end.nearest.atSeconds;
  const { runSpeed, height } = view.tunables.player;
  const left = travelSeconds({ x: end.x, y: end.y - height / 2 }, goal.at, runSpeed);
  const idles = candidate.plan === still && Math.abs(end.x - goal.at.x) > ARRIVED;
  const missed = goal.touch ? MISSED_PICKUP_COST : 0;
  // A detour is there to get it moving: standing where it got nowhere is the one thing not to do.
  const idleCost = goal.key === DETOUR_KEY ? COST.idleDetour : COST.idle;
  return base + end.seconds + left + missed + (idles ? idleCost : 0);
}

export function forecastWorld(view: BotView, player: PlayerState): ForecastWorld {
  const { terrain } = view.arena;
  const feet = { x: player.x - player.width / 2, y: player.y, w: player.width };
  const grip = player.grounded ? groundFrictionBelow(terrain, feet) : 1;
  const chill = chillSlow(view.ice, player, view.tunables);
  return { terrain, killZone: view.killZone, tunables: view.tunables, grip, chill };
}

/** The bot's best move toward `goal` right now. */
export function chooseMove(scoring: Scoring, profile: BotProfile): MoveChoice {
  const { view, self, goal } = scoring;
  const { player } = self;
  const world = forecastWorld(view, player);
  const moves = player.grounded ? groundMoves(view, self, profile) : airMoves(view, self);
  let best = { candidate: moves[0]!, cost: Infinity };
  for (const candidate of moves) {
    const end = forecastMove(player, candidate.plan, { world, watch: goal.at });
    const cost = costOf(candidate, end, scoring);
    if (cost < best.cost) best = { candidate, cost };
  }
  const { plan } = best.candidate;
  return {
    move: {
      moveX: plan.moveX,
      jumpUntil: plan.jumpSpeed > 0 ? view.timeSeconds + plan.jumpHold : 0,
      // A later headbutt is decided again in the air, from where the jump really is.
      dive: plan.dive?.after === 0 ? plan.dive.direction : null,
    },
    cost: travelSeconds(hurtCenter(player), goal.at, view.tunables.player.runSpeed),
  };
}

/**
 * The jump over something the forecast does not know (a ball, a kart, another blob), or null when
 * that jump would end off the map or a jump needs the button let go first.
 */
export function jumpOver(view: BotView, player: PlayerState, moveX: number): BotMove | null {
  if (!player.grounded || player.prevJump || player.jumpLocked) return null;
  const { jumpSpeed } = view.tunables.player;
  const plan = { ...still, moveX, jumpSpeed, jumpHold: FULL_JUMP_HOLD };
  const at = { world: forecastWorld(view, player), watch: player };
  if (forecastMove(player, plan, at).lethal) return null;
  return { moveX, jumpUntil: view.timeSeconds + FULL_JUMP_HOLD, dive: null };
}

/** True when a headbutt from here in `direction` would end off the map. */
export function diveIsLethal(view: BotView, player: PlayerState, direction: Vec2): boolean {
  const plan = { ...still, dive: { after: 0, direction } };
  const at = { world: forecastWorld(view, player), watch: direction };
  // Afterwards it can steer back, so it is lethal only when steering either way or not is.
  return [-Math.sign(direction.x), 0].every(
    (moveX) => forecastMove(player, { ...plan, moveX }, at).lethal
  );
}
