import type { PlayerInput } from "@/shared/types/gameInput.types";
import type { Vec2 } from "@/shared/types/gameGeometry.types";
import { EMPTY_PLAYER_INPUT } from "@/shared/utils/gameInputMapping";
import { nextRandom } from "@/shared/utils/seededRandom";
import { isCarried } from "@/shared/utils/streamRide";
import { isFrozen } from "@/features/ice/api/iceApi";
import { hurtCenter, type PlayerState } from "@/features/player/api/playerApi";
import { chooseAttack, type Attack } from "@/features/bots/services/botAttack";
import { chooseGoal } from "@/features/bots/services/botGoals";
import {
  DETOUR_KEY,
  NO_WAY_COST,
  canJump,
  chosenMove,
  climbOn,
  diveReadyIn,
  jumpOver,
  startThinking,
  think,
  thinkingSteps,
} from "@/features/bots/services/botMoves";
import { noticedSighting, rememberSighting } from "@/features/bots/services/botPerception";
import { selfIn, type BotSelf, type BotView } from "@/features/bots/services/botView";
import {
  footingAt,
  hasPlanets,
  landingBelow,
  noteThinking,
  routeMapOf,
  routeTo,
  travelSeconds,
  type RouteMap,
} from "@/features/way-finding/api/wayFindingApi";
import { RESTING, type BotMemory, type BotThought } from "@/features/bots/services/botMemory";
import type { BotGoal, BotMove, Sighting } from "@/features/bots/types/bots.types";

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
  const { x, y, w, h } = view.arena.level.bounds;
  const isRound = hasPlanets(view.tunables.world);
  const at = {
    x: dice.between(x, x + w),
    // Around planets the way there may be down as well as up.
    y: isRound ? dice.between(y, y + h) : self.player.y - dice.between(0, 200),
  };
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
  const [dx, dy] = [detour.at.x - self.player.x, detour.at.y - self.player.y];
  const left = hasPlanets(view.tunables.world) ? Math.hypot(dx, dy) : Math.abs(dx);
  return left < DETOUR_ARRIVED ? null : detour;
}

/**
 * It ran since the last decision and got nowhere: something it cannot forecast (a ball, a kart) is
 * in the way. On the ground or on a ball it jumps over; held up in the air it wriggles either way.
 */
function getPast(memory: BotMemory, { view, self, dice }: Turn): BotMove | null {
  const { player } = self;
  const { lastAt } = memory;
  // Its speed is no sign: wedged between two balls it falls on the spot.
  const isBlocked =
    memory.move.moveX !== 0 &&
    lastAt !== null &&
    Math.hypot(player.x - lastAt.x, player.y - lastAt.y) < BLOCKED_DISTANCE;
  if (!isBlocked) return null;
  if (canJump(player)) return jumpOver(view, player, memory.move.moveX);
  return { ...RESTING, moveX: dice.between(-1, 1) < 0 ? -1 : 1 };
}

/** Seconds to a goal by the shortest known way; as the crow flies and dear when it knows none. */
function secondsTo(goal: BotGoal, { view, self, map }: Turn): number {
  const { player } = self;
  const { terrain } = view.arena;
  const below = player.grounded
    ? player
    : (landingBelow(terrain, player, view.tunables.world) ?? player);
  const route = routeTo(map, goal);
  const way = isCarried(player)
    ? route.riding(hurtCenter(player))
    : route.from(footingAt(terrain, below));
  if (way !== null) return way;
  return travelSeconds(hurtCenter(player), goal.at, view.tunables) + NO_WAY_COST;
}

/** A headbutt it can follow with another (it touched a reset) is flown out first. */
const isFlyingOn = ({ view, self: { player } }: Turn): boolean =>
  !player.grounded &&
  (view.dive.motions[player.id]?.phase ?? "idle") !== "idle" &&
  diveReadyIn(view, player) !== null;

/**
 * On the ground bots take turns to think, so two of them do not weigh moves in the same step
 * (with four, the first and the last share a turn). In the air there is no time to wait for it.
 */
const THINKING_TURNS = 3;

/** It is time to decide: in the air when due, on the ground at the turn nearest to that. */
function mayThink(memory: BotMemory, { view, self }: Turn): boolean {
  if (!self.player.grounded) return view.timeSeconds >= memory.nextDecisionAt;
  const { stepHz } = view.tunables.sim;
  const steps = thinkingSteps(view);
  const round = steps * THINKING_TURNS;
  const turn = (self.player.slot % THINKING_TURNS) * steps;
  const isDue = view.timeSeconds >= memory.nextDecisionAt - round / stepHz / 2;
  return isDue && Math.round(view.timeSeconds * stepHz) % round === turn;
}

/** Decides where to go, and lists the moves to weigh for it. */
function startDecision(memory: BotMemory, turn: Turn, engaged: boolean): BotMemory {
  const { view, self, sighting } = turn;
  const now = view.timeSeconds;
  const wayTo = (goal: BotGoal): number => secondsTo(goal, turn);
  const goal = chooseGoal(view, self, { ...memory, sighting, secondsTo: wayTo });
  const detour = currentDetour(memory, turn);
  const heading = detour ? { key: DETOUR_KEY, at: detour.at, touch: false } : goal;
  const past = getPast(memory, turn);
  const { decisionSeconds } = memory.profile;
  const decided: BotMemory = {
    ...memory,
    detour,
    move: past ?? memory.move,
    thought: past ? null : startThinking(view, self, { ...memory, heading }),
    lastAt: { x: self.player.x, y: self.player.y },
    // Turns come at set steps: what one decision waited too long, the next one gets back.
    nextDecisionAt: Math.max(memory.nextDecisionAt, now - decisionSeconds) + decisionSeconds,
  };
  return detour ? decided : trackProgress(decided, { goal, cost: wayTo(goal), engaged }, turn);
}

/** Weighs a share of the moves; with the last share it takes the best one up. */
function goOnThinking(memory: BotMemory, thought: BotThought, turn: Turn): BotMemory {
  const { view, self, map } = turn;
  noteThinking(map);
  const next = think(thought, { view, self, route: routeTo(map, thought.heading) });
  if (next.weighed < next.choices.length) return { ...memory, thought: next };
  const move = chosenMove(next, self.player);
  if (!move) return { ...memory, thought: null, nextDecisionAt: view.timeSeconds };
  const jumpUntil = self.player.grounded
    ? move.jumpUntil
    : Math.max(move.jumpUntil, memory.move.jumpUntil);
  return { ...memory, thought: null, move: { ...move, jumpUntil } };
}

/** Where to go and with which move: decided once per decision interval, over a few steps. */
function decide(memory: BotMemory, turn: Turn, engaged: boolean): BotMemory {
  const climb = climbOn(turn.view, turn.self.player, memory.move);
  if (climb) return { ...memory, thought: null, move: climb };
  const canStart = !memory.thought && mayThink(memory, turn) && !isFlyingOn(turn);
  const next = canStart ? startDecision(memory, turn, engaged) : memory;
  // Around planets choosing where to go is a step's work of its own.
  const isStarting = canStart && hasPlanets(turn.view.tunables.world);
  return next.thought && !isStarting ? goOnThinking(next, next.thought, turn) : next;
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

/** Its headbutt has begun and is not over: the button that began it is best let go. */
const isHeadbutting = (view: BotView, player: PlayerState): boolean => {
  const phase = view.dive.motions[player.id]?.phase;
  return phase === "windup" || phase === "travel";
};

/** What a bot does on one step. Call it every sim step with the memory it gave last. */
export function botInput(view: BotView, slot: number, memory: BotMemory): BotTurn {
  const now = view.timeSeconds;
  const sightings = rememberSighting(memory.sightings, view, { slot, profile: memory.profile });
  const self = selfIn(view, slot);
  if (!self) {
    return {
      input: idleInput,
      memory: { ...memory, sightings, move: RESTING, thought: null, goal: null },
    };
  }
  if (isFrozen(view.ice, self.player)) {
    const jump = Math.floor(now / MASH_SECONDS) % 2 === 0;
    return {
      input: { ...idleInput, jump },
      memory: { ...memory, sightings, move: RESTING, thought: null },
    };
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
    // Held through a headbutt, jump would make it roll on past its landing.
    jump: view.timeSeconds < move.jumpUntil && !letsGo && !isHeadbutting(view, self.player),
    crouch: move.sinks === true && !self.player.grounded,
    aimX: attack.aim?.x ?? 0,
    aimY: attack.aim?.y ?? 0,
    fire: attack.fire,
  };
  if (!move.dive || view.timeSeconds < move.dive.at) return { input, memory: next };
  const press = pressDive(next, self, move.dive.direction);
  return { input: { ...input, ...press.buttons }, memory: press.memory };
}
