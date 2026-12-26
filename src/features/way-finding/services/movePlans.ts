import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import { fromBody, isUpright, toBody } from "@/shared/utils/localDown";
import { UPRIGHT } from "@/features/way-finding/services/planetGround";
import type {
  ForecastStart,
  MovePlan,
  PlanChoice,
  ResetPoint,
} from "@/features/way-finding/types/wayFinding.types";

/**
 * The moves a player could make: the one list behind both a bot's choice of this moment and the
 * links of the route map, so every link on a route is a move the bot really considers.
 */

/** Longer than a jump's rise: held to the top. */
export const FULL_JUMP_HOLD = 0.65;
const HOP_HOLD = 0.1;
/** A jump-and-headbutt starts the headbutt near the top of the jump. */
const JUMP_DIVE_AFTER = 0.55;
/** Moments in a jump at which it may headbutt at a reset, and how near that reset must be. */
const RESET_DIVE_AFTER = [0.15, 0.35, 0.55] as const;
const RESET_RANGE = 520;
/** The game snaps a headbutt to sixteen ways. */
const DIVE_STEP = Math.PI / 8;

/** Extra seconds a move must save to be worth it. */
const EFFORT = { hop: 0.12, jump: 0.15, wallJump: 0.1, dive: 0.6 } as const;

export const STILL: MovePlan = {
  moveX: 0,
  jumpSpeed: 0,
  launchX: null,
  jumpHold: 0,
  dive: null,
  walkSeconds: 0,
  climbs: null,
};

const SIDES = [-1, 1] as const;
const CLIMBS = ["across", "back"] as const;

const diveWay = (step: number): Vec2 => {
  const clean = (value: number): number => (Math.abs(value) < 1e-9 ? 0 : value);
  return { x: clean(Math.cos(step * DIVE_STEP)), y: clean(Math.sin(step * DIVE_STEP)) };
};

/** Straight up, level and everything between; and a little below level. */
const AIR_DIVES: readonly Vec2[] = [-9, -8, -7, -6, -5, -4, -3, -2, -1, 0, 1].map(diveWay);

/** The headbutt direction the game makes of an aim along `x, y`. */
export const diveDirection = ({ x, y }: Vec2): Vec2 =>
  diveWay(Math.round(Math.atan2(y, x) / DIVE_STEP));

/**
 * Headbutts are told as the body sees them (up is away from its feet); a player aims them in the
 * world, in the game's sixteen ways. The same plans for a body whose down is `down`.
 */
export function aimedOn(down: Vec2, choices: readonly PlanChoice[]): readonly PlanChoice[] {
  if (isUpright(down)) return choices;
  return choices.map((choice) => {
    const { dive } = choice.plan;
    if (!dive) return choice;
    const direction = diveDirection(fromBody(down, dive.direction));
    return { ...choice, plan: { ...choice.plan, dive: { ...dive, direction } } };
  });
}

/** The resets as a body that is not upright sees them, itself at 0, 0. */
const seenFrom = (start: ForecastStart, down: Vec2, resets: readonly ResetPoint[]): ResetPoint[] =>
  resets.map((reset) => ({
    ...reset,
    ...toBody(down, { x: reset.x - start.x, y: reset.y - start.y }),
  }));

/** Headbutts out of a jump that way, aimed at the resets near enough to touch. */
function resetJumps(
  jump: MovePlan,
  start: ForecastStart,
  { tunables, resets }: { tunables: GameTunables; resets: readonly ResetPoint[] }
): PlanChoice[] {
  const { player, world } = tunables;
  return resets.flatMap((reset) => {
    const dx = reset.x - start.x;
    if (Math.hypot(dx, reset.y - start.y) > RESET_RANGE || dx * jump.moveX < 0) return [];
    return RESET_DIVE_AFTER.map((after) => {
      const from = {
        x: start.x + jump.moveX * player.runSpeed * after,
        y:
          start.y -
          player.height / 2 -
          jump.jumpSpeed * after +
          (world.gravity * after * after) / 2,
      };
      const direction = diveDirection({ x: reset.x - from.x, y: reset.y - from.y });
      return { plan: { ...jump, dive: { after, direction } }, effort: EFFORT.jump + EFFORT.dive };
    });
  });
}

interface Abilities {
  tunables: GameTunables;
  resets: readonly ResetPoint[];
  dive: boolean;
}

/** What a blob on its feet may do besides walking. */
export function jumpPlans(start: ForecastStart, has: Abilities): readonly PlanChoice[] {
  const { down = UPRIGHT } = start;
  if (isUpright(down)) return uprightJumps(start, has);
  const resets = seenFrom(start, down, has.resets);
  return aimedOn(down, uprightJumps({ ...start, x: 0, y: 0 }, { ...has, resets }));
}

function uprightJumps(start: ForecastStart, has: Abilities): PlanChoice[] {
  const { jumpSpeed } = has.tunables.player;
  const jumpTo = (moveX: number): MovePlan => ({
    ...STILL,
    moveX,
    jumpSpeed,
    jumpHold: FULL_JUMP_HOLD,
  });
  const choices: PlanChoice[] = [
    // Half a stick lands halfway: ledges close by.
    ...[-1, -0.5, 0, 0.5, 1].map((x) => ({ plan: jumpTo(x), effort: EFFORT.jump })),
    ...[-1, 0, 1].map((x) => ({ plan: { ...jumpTo(x), jumpHold: HOP_HOLD }, effort: EFFORT.hop })),
    ...SIDES.flatMap((x) =>
      CLIMBS.map((climbs) => ({ plan: { ...jumpTo(x), climbs }, effort: EFFORT.jump }))
    ),
  ];
  if (!has.dive) return choices;
  for (const x of SIDES) {
    for (const direction of [{ x, y: 0 }, diveWay(x < 0 ? -6 : -2), diveWay(-4)]) {
      const plan = { ...jumpTo(x), dive: { after: JUMP_DIVE_AFTER, direction } };
      choices.push({ plan, effort: EFFORT.jump + EFFORT.dive });
    }
    choices.push(...resetJumps(jumpTo(x), start, has));
  }
  return choices;
}

/** Headbutts on level ground. */
export const groundDivePlans: readonly PlanChoice[] = SIDES.map((x) => ({
  plan: { ...STILL, moveX: x, dive: { after: 0, direction: { x, y: 0 } } },
  effort: EFFORT.dive,
}));

/** Steering in the air. */
export const airPlans: readonly PlanChoice[] = [-1, -0.5, 0, 0.5, 1].map((moveX) => ({
  plan: { ...STILL, moveX },
  effort: 0,
}));

/** Headbutts in the air, `after` seconds from now. */
export const airDivePlans = (after: number): PlanChoice[] =>
  AIR_DIVES.map((direction) => ({
    plan: { ...STILL, moveX: Math.sign(direction.x), dive: { after, direction } },
    effort: EFFORT.dive,
  }));

/** Crouched out of a stream, to either side or straight down. */
export const sinkPlans: readonly PlanChoice[] = [-1, 0, 1].map((moveX) => ({
  plan: { ...STILL, moveX, sinks: true },
  effort: 0,
}));

/** The ways out of a stream that carries it: a jump, a headbutt, or down through it. */
export function ridePlans({ down = UPRIGHT }: ForecastStart, tunables: GameTunables): PlanChoice[] {
  const jump = { ...STILL, jumpSpeed: tunables.player.jumpSpeed, jumpHold: FULL_JUMP_HOLD };
  const jumps = [-1, 0, 1].map((moveX) => ({ plan: { ...jump, moveX }, effort: EFFORT.jump }));
  return [...sinkPlans, ...jumps, ...aimedOn(down, airDivePlans(0))];
}

/** Off the wall on side `wallDir`, once or all the way up. */
export function wallJumpPlans(wallDir: -1 | 1, { player }: GameTunables): PlanChoice[] {
  const away = -wallDir;
  const plan = {
    ...STILL,
    moveX: away,
    jumpSpeed: player.wallJumpSpeedY,
    jumpHold: FULL_JUMP_HOLD,
    launchX: away * player.wallJumpSpeedX,
  };
  return [null, ...CLIMBS].map((climbs) => ({
    plan: { ...plan, climbs },
    effort: EFFORT.wallJump,
  }));
}

/** Toward a wall, to jump off it. */
export const climbOnPlans: readonly PlanChoice[] = SIDES.flatMap((moveX) =>
  CLIMBS.map((climbs) => ({ plan: { ...STILL, moveX, climbs }, effort: 0 }))
);

/** Extra seconds for a landing that is a near miss: a safer one is worth a detour. */
export const NEAR_MISS_COST = 2;
