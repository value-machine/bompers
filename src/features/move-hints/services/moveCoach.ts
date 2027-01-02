import type { PlayerInputs, SlotSources } from "@/shared/types/gameInput.types";
import { controlLabels } from "@/shared/utils/gameInputLabels";
import { inputSourceKey } from "@/shared/utils/gameInputMapping";
import { isBurning, type BlobFireState } from "@/features/blob-fire/api/blobFireApi";
import type { CombatState } from "@/features/combat/api/combatApi";
import type { DiveState } from "@/features/dive/api/diveApi";
import { isFrozen, type IceState } from "@/features/ice/api/iceApi";
import { driverIds, type KartsState } from "@/features/karts/api/kartsApi";
import type { PlayerState } from "@/features/player/api/playerApi";
import {
  MOVE_LESSONS,
  type LearnerView,
  type MoveLesson,
} from "@/features/move-hints/services/moveLessons";
import type { MoveHint, MoveId } from "@/features/move-hints/types/moveHints.types";

/** The slices of the match the coach reads (the match's `GameState` fits). Never written to. */
export interface CoachWorld {
  timeSeconds: number;
  round: { phase: "playing" | "ended" };
  combat: CombatState;
  dive: DiveState;
  ice: IceState;
  blobFire: BlobFireState;
  karts: KartsState;
}

export interface CoachFrame {
  /** Players in play: a blob waiting to respawn gets no bubble. */
  players: readonly PlayerState[];
  inputs: PlayerInputs;
  /** The direction keys of a keyboard go by each blob's own down (planet controls). */
  keysFollowDown?: boolean;
}

/** What the player on one input device has learned, and how long each limited bubble was up. */
interface LearnerMemory {
  learned: Set<MoveId>;
  shownSeconds: Map<MoveId, number>;
}

/** By input device (`inputSourceKey`). */
export type CoachMemory = Map<string, LearnerMemory>;

/** Kept until the page closes, so a rematch or a new match does not teach the same people again. */
const pageMemory: CoachMemory = new Map();

/** What the coach remembers about a slot within one round. */
interface SlotWatch {
  /** The last lost health, when crouching would have helped against that hit; else -Infinity. */
  hurtAt: number;
  /** Jump has been held since the round opened: the press that chose "play" in a menu. */
  jumpHeldOver: boolean;
  /** Jumps that held press made; they teach nothing. */
  heldOverJumps: number;
  /** Until when a bubble stays after its useful moment, sim seconds. */
  lingerUntil: Map<MoveId, number>;
}

/**
 * Decides which move each player's bubble asks for. It only reads the state after the steps
 * (counters, dive phases, combat events), so the sim stays the same with or without it.
 */
export interface MoveCoach {
  /** Call once per frame, after its steps. At most one hint per player. */
  observe: (world: CoachWorld, frame: CoachFrame) => MoveHint[];
  /** The next `observe` reads a fresh round; what was learned stays. */
  newRound: () => void;
}

/** A device that sits out a match is forgotten: whoever takes it next is likely someone else. */
function forgetAbsent(memory: CoachMemory, sources: SlotSources): void {
  const present = new Set(sources.map((source) => source && inputSourceKey(source)));
  for (const key of memory.keys()) if (!present.has(key)) memory.delete(key);
}

function memoryOf(memory: CoachMemory, key: string): LearnerMemory {
  const known = memory.get(key);
  if (known) return known;
  const fresh: LearnerMemory = { learned: new Set(), shownSeconds: new Map() };
  memory.set(key, fresh);
  return fresh;
}

/**
 * The blob's own blast went off under it and it is flying up. The blob has moved since the
 * explosion, so its place is taken back to that moment first.
 */
function isRocketJump(world: CoachWorld, player: PlayerState, since: number): boolean {
  if (player.grounded || player.vy >= 0) return false;
  return world.combat.events.some((event) => {
    if (event.type !== "explosion" || event.timeSeconds < since) return false;
    if (event.byPlayerSlot !== player.slot) return false;
    const age = world.timeSeconds - event.timeSeconds;
    const feet = { x: player.x - player.vx * age, y: player.y - player.vy * age };
    const isUnder = event.y >= feet.y - player.height / 2;
    return (
      isUnder && Math.hypot(event.x - feet.x, event.y - feet.y) <= event.radius + player.height
    );
  });
}

/**
 * The latest hit decides whether "crouch, less damage" is true: one that crouching does not help
 * against also takes back a bubble an earlier hit brought up.
 */
function noteHurt(world: CoachWorld, watch: SlotWatch, at: { slot: number; since: number }): void {
  for (const event of world.combat.events) {
    if (event.type !== "playerHit" || event.timeSeconds < at.since) continue;
    if (event.victimSlot !== at.slot || event.damage === 0) continue;
    watch.hurtAt = event.ignoresCrouch ? -Infinity : event.timeSeconds;
    if (event.ignoresCrouch) watch.lingerUntil.delete("crouch");
  }
}

/** Leaves out the hop of a menu press that is still held when the round opens. */
function noteHeldOverJump(watch: SlotWatch, player: PlayerState, jumpHeld: boolean): void {
  watch.jumpHeldOver &&= jumpHeld;
  if (watch.jumpHeldOver) watch.heldOverJumps = player.jumpCount;
}

function viewOf(
  world: CoachWorld,
  player: PlayerState,
  at: { inputs: PlayerInputs; watch: SlotWatch; since: number }
): LearnerView {
  const motion = world.dive.motions[player.id];
  const inDive = motion?.phase === "windup" || motion?.phase === "travel";
  return {
    player,
    input: at.inputs[player.slot],
    weapon: world.combat.fighters.get(player.id)?.weapon ?? null,
    jumped: player.jumpCount > at.watch.heldOverJumps,
    diving: motion && inDive ? motion.trigger : null,
    burning: isBurning(world.blobFire, player),
    sinceHurt: world.timeSeconds - at.watch.hurtAt,
    rocketJumped: isRocketJump(world, player, at.since),
  };
}

/** The first lesson that is still to learn, still has time and is useful now (or was just now). */
function nextLesson(
  view: LearnerView,
  at: { memory: LearnerMemory; watch: SlotWatch; now: number }
): MoveLesson | undefined {
  const { memory, watch, now } = at;
  return MOVE_LESSONS.find((lesson) => {
    const { move, maxSeconds = Infinity, lingerSeconds = 0 } = lesson;
    if (memory.learned.has(move)) return false;
    if ((memory.shownSeconds.get(move) ?? 0) >= maxSeconds) return false;
    if (lesson.useful(view)) {
      watch.lingerUntil.set(move, now + lingerSeconds);
      return true;
    }
    return now < (watch.lingerUntil.get(move) ?? 0);
  });
}

/** A coach for one match: `sources` says who plays which slot, and so with which keys. */
export function createMoveCoach(sources: SlotSources, memory: CoachMemory = pageMemory): MoveCoach {
  forgetAbsent(memory, sources);
  let watches = new Map<number, SlotWatch>();
  let lookedAt = 0;

  const watchOf = (slot: number): SlotWatch => {
    const watch = watches.get(slot) ?? {
      hurtAt: -Infinity,
      jumpHeldOver: true,
      heldOverJumps: 0,
      lingerUntil: new Map(),
    };
    watches.set(slot, watch);
    return watch;
  };

  const hintFor = (
    world: CoachWorld,
    player: PlayerState,
    { inputs, keysFollowDown }: CoachFrame
  ): MoveHint | null => {
    const source = sources[player.slot];
    if (!source) return null;
    const learner = memoryOf(memory, inputSourceKey(source));
    const watch = watchOf(player.slot);
    noteHurt(world, watch, { slot: player.slot, since: lookedAt });
    noteHeldOverJump(watch, player, inputs[player.slot]?.jump === true);
    const view = viewOf(world, player, { inputs, watch, since: lookedAt });
    for (const { move, done } of MOVE_LESSONS) if (done(view)) learner.learned.add(move);
    const now = world.timeSeconds;
    const lesson = nextLesson(view, { memory: learner, watch, now });
    if (!lesson) return null;
    const { move, words, keys } = lesson;
    const shown = (learner.shownSeconds.get(move) ?? 0) + (now - lookedAt);
    learner.shownSeconds.set(move, shown);
    return {
      playerId: player.id,
      slot: player.slot,
      move,
      words,
      keys: keys(controlLabels(source, keysFollowDown ? player.down : undefined)),
    };
  };

  return {
    observe: (world, frame) => {
      const { players } = frame;
      if (world.round.phase === "ended") return [];
      // A knocked-out blob comes back fresh: no old hit or wall to talk about.
      for (const slot of watches.keys())
        if (!players.some((player) => player.slot === slot)) watches.delete(slot);
      // In an ice block or on a kart seat the same buttons do something else.
      const seated = driverIds(world.karts);
      const free = players.filter((p) => !seated.has(p.id) && !isFrozen(world.ice, p));
      const hints = free.flatMap((player) => hintFor(world, player, frame) ?? []);
      lookedAt = world.timeSeconds;
      return hints;
    },
    newRound: () => {
      watches = new Map();
      lookedAt = 0;
    },
  };
}
