import type { PlayerInput } from "@/shared/types/gameInput.types";
import type { Vec2 } from "@/shared/types/gameGeometry.types";
import { EMPTY_PLAYER_INPUT } from "@/shared/utils/gameInputMapping";
import { hashSeed, nextRandom } from "@/shared/utils/seededRandom";
import { isFrozen } from "@/features/ice/api/iceApi";
import { hurtCenter } from "@/features/player/api/playerApi";
import { chooseAttack, type Attack } from "@/features/bots/services/botAttack";
import { chooseGoal } from "@/features/bots/services/botGoals";
import {
  DETOUR_KEY,
  NO_WAY_COST,
  chooseMove,
  climbOn,
  diveReadyIn,
  jumpOver,
} from "@/features/bots/services/botMoves";
import { noticedSighting, rememberSighting } from "@/features/bots/services/botPerception";
import { botProfile } from "@/features/bots/services/botProfile";
import { selfIn, type BotSelf, type BotView } from "@/features/bots/services/botView";
import {
  footingAt,
  landingBelow,
  routeMapOf,
  routeTo,
  travelSeconds,
  type RouteMap,
} from "@/features/way-finding/api/wayFindingApi";
import type { BotGoal, BotMemory, BotMove, Sighting } from "@/features/bots/types/bots.types";

/**
 * The computer player: `botInput(view, slot, memory)` gives the `PlayerInput` a person in that
 * slot might give on this step, and what to remember for the next one. Pure: the time comes from
 * the round, chance from a seeded number in the memory, and nothing it is given is changed.
 */

/** Seconds a mood (aim error, how far it likes to stand off) lasts. */
const MOOD_SECONDS = { min: 0.35, max: 1 } as const;
/** Without getting closer for this long it gives up on the straight way and walks somewhere else. */
const NO_PROGRESS_SECONDS = 1.6;
/** A pickup it could not reach it leaves alone this long. */
const GIVE_UP_SECONDS = 12;
/** A detour ends this close to its place. */
const DETOUR_ARRIVED = 40;
/** A run that moved it less than this since the last decision is blocked. */
const BLOCKED_DISTANCE = 4;
/** Airborne yet falling slower than this: it lies on something the ground test does not count. */
const WEDGED_FALL_SPEED = 60;
/** Armed on the ground, it rises this long before a mid-air headbutt press. */
const RISE_SECONDS = 0.1;
const DETOUR_SECONDS = { min: 1.2, max: 3 } as const;
/** Getting this much closer (seconds of travel) counts as progress. */
const PROGRESS = 0.15;
/** A frozen player hammers jump this fast, seconds per press or release. */
const MASH_SECONDS = 0.1;
/** It jumps for a rocket that would pass this close within this time. */
const DODGE_DISTANCE = 50;
const DODGE_SECONDS = 0.45;
const DODGE_JUMP_HOLD = 0.3;

const RESTING: BotMove = {
  moveX: 0,
  jumpUntil: 0,
  freshJump: false,
  dive: null,
  climbs: null,
};

/** A fresh memory: `skill` 0 (easiest) … 1 (hardest); the same seed plays the same way. */
export function createBotMemory({ skill, seed }: { skill: number; seed: number }): BotMemory {
  const profile = botProfile(skill);
  const start = nextRandom(hashSeed(`bot:${seed}`));
  return {
    profile,
    rngState: start.state,
    sightings: [],
    // Each at its own moment, so several bots never all think in the same step.
    nextDecisionAt: start.value * profile.decisionSeconds,
    move: RESTING,
    goal: null,
    givenUp: [],
    lastX: Infinity,
    bestCost: Infinity,
    bestCostAt: 0,
    detour: null,
    aimError: 0,
    standOff: 0.5,
    nextMoodAt: 0,
    triggerAt: 0,
    judgedRocketId: 0,
  };
}

/** Draws from the memory's random state; read `state` back when done. */
interface Dice {
  state: number;
  between: (min: number, max: number) => number;
}

function diceFrom(rngState: number): Dice {
  const dice: Dice = {
    state: rngState,
    between: (min, max) => {
      const drawn = nextRandom(dice.state);
      dice.state = drawn.state;
      return min + (max - min) * drawn.value;
    },
  };
  return dice;
}

interface Turn {
  view: BotView;
  self: BotSelf;
  dice: Dice;
  sighting: Sighting | null;
  map: RouteMap;
}

/** A new aim error and stand-off distance now and then. */
function changeMood(memory: BotMemory, { view, dice }: Turn): BotMemory {
  if (view.timeSeconds < memory.nextMoodAt) return memory;
  const { aimErrorRadians } = memory.profile;
  return {
    ...memory,
    aimError: dice.between(-aimErrorRadians, aimErrorRadians),
    standOff: dice.between(0, 1),
    nextMoodAt: view.timeSeconds + dice.between(MOOD_SECONDS.min, MOOD_SECONDS.max),
  };
}

/** A random place in the level to walk toward for a while. */
function startDetour(memory: BotMemory, { view, dice, self }: Turn): BotMemory {
  const { x, w } = view.arena.level.bounds;
  const at = { x: dice.between(x, x + w), y: self.player.y - dice.between(0, 200) };
  const until = view.timeSeconds + dice.between(DETOUR_SECONDS.min, DETOUR_SECONDS.max);
  return { ...memory, detour: { at, until }, bestCost: Infinity, bestCostAt: until };
}

/** Leaves a pickup it could not reach alone for a while; a rival it never gives up on. */
function giveUp(memory: BotMemory, goal: BotGoal, now: number): BotMemory {
  if (!goal.touch) return memory;
  const still = memory.givenUp.filter((lost) => lost.until > now);
  return { ...memory, givenUp: [...still, { key: goal.key, until: now + GIVE_UP_SECONDS }] };
}

/** How long it may go without getting closer: a moving part comes round in its own time. */
const patience = ({ view }: Turn): number =>
  NO_PROGRESS_SECONDS + Math.max(0, ...view.arena.terrain.movers.map((m) => m.motion.periodS));

/** Notes how close the bot is to its goal; long without getting closer, it starts a detour. */
function trackProgress(
  memory: BotMemory,
  now: { goal: BotGoal; cost: number; engaged: boolean },
  turn: Turn
): BotMemory {
  const { timeSeconds } = turn.view;
  const isNew = now.goal.key !== memory.goal?.key;
  const closer = now.cost < memory.bestCost - PROGRESS;
  if (isNew || closer || now.engaged || now.goal.key === "stay") {
    return { ...memory, goal: now.goal, bestCost: now.cost, bestCostAt: timeSeconds };
  }
  const next = { ...memory, goal: now.goal };
  if (timeSeconds - memory.bestCostAt < patience(turn)) return next;
  return startDetour(giveUp(next, now.goal, timeSeconds), turn);
}

/** The detour it is on, until its time is over or it is there. */
function currentDetour({ detour }: BotMemory, { view, self }: Turn): BotMemory["detour"] {
  if (!detour || view.timeSeconds >= detour.until) return null;
  return Math.abs(detour.at.x - self.player.x) < DETOUR_ARRIVED ? null : detour;
}

/**
 * It ran since the last decision and got nowhere: something it cannot forecast (a ball, a kart) is
 * in the way. On the ground it jumps over; held up in the air it wriggles either way.
 */
function getPast(memory: BotMemory, { view, self, dice }: Turn): BotMove | null {
  const { player } = self;
  const isBlocked =
    memory.move.moveX !== 0 &&
    Math.abs(player.x - memory.lastX) < BLOCKED_DISTANCE &&
    Math.abs(player.vy) < WEDGED_FALL_SPEED;
  if (!isBlocked) return null;
  if (player.grounded) return jumpOver(view, player, memory.move.moveX);
  return { ...RESTING, moveX: dice.between(-1, 1) < 0 ? -1 : 1 };
}

/** Seconds to a goal by the shortest known way; as the crow flies and dear when it knows none. */
function secondsTo(goal: BotGoal, { view, self, map }: Turn): number {
  const { player } = self;
  const { terrain } = view.arena;
  const below = player.grounded ? player : (landingBelow(terrain, player) ?? player);
  const way = routeTo(map, goal).from(footingAt(terrain, below));
  if (way !== null) return way;
  return travelSeconds(hurtCenter(player), goal.at, view.tunables.player.runSpeed) + NO_WAY_COST;
}

/** A headbutt it can follow with another (it touched a reset) is flown out first. */
const isFlyingOn = ({ view, self: { player } }: Turn): boolean =>
  !player.grounded &&
  (view.dive.motions[player.id]?.phase ?? "idle") !== "idle" &&
  diveReadyIn(view, player) !== null;

/** Decides where to go and with which move, once per decision interval. */
function decide(memory: BotMemory, turn: Turn, engaged: boolean): BotMemory {
  const { view, self, sighting, map } = turn;
  const now = view.timeSeconds;
  const climb = climbOn(view, self.player, memory.move);
  if (climb) return { ...memory, move: climb };
  if (now < memory.nextDecisionAt || isFlyingOn(turn)) return memory;
  const wayTo = (goal: BotGoal): number => secondsTo(goal, turn);
  const goal = chooseGoal(view, self, { ...memory, sighting, map, secondsTo: wayTo });
  const detour = currentDetour(memory, turn);
  const heading = detour ? { key: DETOUR_KEY, at: detour.at, touch: false } : goal;
  const scoring = { view, self, goal: heading, route: routeTo(map, heading) };
  const move = getPast(memory, turn) ?? chooseMove(scoring, memory);
  const jumpUntil = self.player.grounded
    ? move.jumpUntil
    : Math.max(move.jumpUntil, memory.move.jumpUntil);
  const decided: BotMemory = {
    ...memory,
    detour,
    move: { ...move, jumpUntil },
    lastX: self.player.x,
    nextDecisionAt: now + memory.profile.decisionSeconds,
  };
  return detour ? decided : trackProgress(decided, { goal, cost: wayTo(goal), engaged }, turn);
}

/** Jumps for a rocket it has noticed coming at it, if its skill lets it; decided once per rocket. */
function dodge(memory: BotMemory, { view, self, dice }: Turn): BotMemory {
  const centre = hurtCenter(self.player);
  const coming = view.combat.rockets.find((rocket) => {
    if (rocket.ownerSlot === self.player.slot || rocket.id <= memory.judgedRocketId) return false;
    if (rocket.age < memory.profile.reactionSeconds) return false;
    const { rocket: straight, homing } = view.tunables.combat;
    const speed = rocket.kind === "homing" ? homing.speed : straight.speed;
    const [dx, dy] = [centre.x - rocket.x, centre.y - rocket.y];
    const ahead = dx * rocket.dirX + dy * rocket.dirY;
    const aside = Math.abs(dx * rocket.dirY - dy * rocket.dirX);
    return ahead > 0 && ahead < speed * DODGE_SECONDS && aside < DODGE_DISTANCE;
  });
  if (!coming) return memory;
  const judged = { ...memory, judgedRocketId: coming.id };
  const jumps = dice.between(0, 1) < memory.profile.dodgeChance && self.player.grounded;
  if (!jumps) return judged;
  return { ...judged, move: { ...memory.move, jumpUntil: view.timeSeconds + DODGE_JUMP_HOLD } };
}

/** Turns an attack into memory: a rested trigger, a headbutt to press, a jump to headbutt from. */
function followAttack(memory: BotMemory, attack: Attack, { view, dice }: Turn): BotMemory {
  if (!attack.fired) return memory;
  const triggerAt = view.timeSeconds + dice.between(0, memory.profile.triggerGapSeconds);
  const move = attack.bash
    ? { ...memory.move, dive: { direction: attack.bash, at: view.timeSeconds } }
    : memory.move;
  return { ...memory, triggerAt, move };
}

/**
 * A headbutt still to press: with fire when unarmed, else with a mid-air jump press (from the
 * ground it jumps first). A button that is still down is let go first, so the press counts.
 */
function pressDive(
  memory: BotMemory,
  { player, fighter }: BotSelf,
  direction: Vec2
): { memory: BotMemory; buttons: Partial<PlayerInput> } {
  const button = fighter.weapon ? "jump" : "fire";
  if (button === "jump" && player.airSeconds < RISE_SECONDS) {
    // Off the ground first. A press while the button is still down would not count as a jump.
    return { memory, buttons: { jump: !player.grounded || !player.prevJump } };
  }
  const isDown = button === "jump" ? player.prevJump : fighter.prevFire;
  const move = { ...memory.move, jumpUntil: 0, dive: isDown ? memory.move.dive : null };
  const aim = { aimX: direction.x, aimY: direction.y };
  return {
    memory: { ...memory, move },
    buttons: { ...aim, jump: button === "jump" && !isDown, fire: button === "fire" && !isDown },
  };
}

const idleInput: PlayerInput = { ...EMPTY_PLAYER_INPUT, connected: true };

/** A bot's answer to one step: its input, and its memory for the next step. */
interface BotTurn {
  input: PlayerInput;
  memory: BotMemory;
}

/** Every headbutt reset of the level, there or about to come back. */
const resetsOf = (view: BotView) =>
  view.fixedPickups
    .filter(({ itemId }) => itemId === "dive-reset")
    .map(({ pointIndex, x, y }) => ({ id: pointIndex, x, y }));

/** What a bot does on one step. Call it every sim step with the memory it gave last. */
export function botInput(view: BotView, slot: number, memory: BotMemory): BotTurn {
  const now = view.timeSeconds;
  const sightings = rememberSighting(memory.sightings, view, { slot, profile: memory.profile });
  const self = selfIn(view, slot);
  if (!self) {
    return { input: idleInput, memory: { ...memory, sightings, move: RESTING, goal: null } };
  }
  if (isFrozen(view.ice, self.player)) {
    const jump = Math.floor(now / MASH_SECONDS) % 2 === 0;
    return { input: { ...idleInput, jump }, memory: { ...memory, sightings, move: RESTING } };
  }
  const sighting = noticedSighting(sightings, now, memory.profile);
  const dice = diceFrom(memory.rngState);
  const map = routeMapOf({
    terrain: view.arena.terrain,
    killZone: view.killZone,
    tunables: view.tunables,
    resets: resetsOf(view),
    timeSeconds: now,
  });
  return play({ ...memory, sightings }, { view, self, dice, sighting, map });
}

/** A free blob's step: mood, attack, move, then the buttons. */
function play(memory: BotMemory, turn: Turn): BotTurn {
  const { view, self, sighting } = turn;
  let next = changeMood(memory, turn);
  const attack = chooseAttack(view, self, { sighting, memory: next });
  next = dodge(decide(next, turn, attack.engaged), turn);
  next = { ...followAttack(next, attack, turn), rngState: turn.dice.state };
  const { move } = next;
  const letsGo = move.freshJump && self.player.prevJump;
  next = { ...next, move: { ...move, freshJump: false } };
  const input: PlayerInput = {
    ...idleInput,
    moveX: move.moveX,
    jump: view.timeSeconds < move.jumpUntil && !letsGo,
    aimX: attack.aim?.x ?? 0,
    aimY: attack.aim?.y ?? 0,
    fire: attack.fire,
  };
  if (!move.dive || view.timeSeconds < move.dive.at) return { input, memory: next };
  const press = pressDive(next, self, move.dive.direction);
  return { input: { ...input, ...press.buttons }, memory: press.memory };
}
