import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { DirectionKey, MoveKeys } from "@/shared/types/gameInput.types";
import { toBody } from "@/shared/utils/localDown";

const rad = (degrees: number): number => (degrees * Math.PI) / 180;

/** Angles between one key's direction on the screen and the way away from, or to, the planet. */
export const KEY_PRESSES = {
  /**
   * A fresh press this near "away" jumps. Over 45°, so half way between two keys both can. The key
   * that jumped keeps the jump to itself until it points further off than `leave`.
   */
  away: { enter: rad(50), leave: rad(65) },
  /** A key pressed this near "toward" may crouch: two keys half way, with room for a few steps. */
  toward: rad(55),
} as const;

type Key = keyof MoveKeys;
const KEYS: readonly Key[] = ["jump", "up", "down", "left", "right"];

const POINTS: Record<DirectionKey, Vec2> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};
const OPPOSITE: Record<DirectionKey, DirectionKey> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};

/** What one keyboard player's keys did up to now. */
export interface KeyMemory {
  /** The keys that are down, and whether each was pressed toward the planet. */
  held: Map<Key, { isToward: boolean }>;
  /** The key that made the last jump press. */
  jumpKey: Key | null;
  /** The jump button as the body last got it. */
  isJumping: boolean;
  /** A press came while the button was down: it was let go for one step, and goes down now. */
  isDue: boolean;
}

/** Keys that are down when they are first seen were pressed for something else: they start nothing. */
export const meetKeys = (keys: MoveKeys): KeyMemory => ({
  held: new Map(KEYS.filter((key) => keys[key]).map((key) => [key, { isToward: false }])),
  jumpKey: null,
  isJumping: false,
  isDue: false,
});

/** After a menu: the keys down now count as held, and none of them as a jump. */
export function resumeKeys(memory: KeyMemory, keys: MoveKeys): KeyMemory {
  const met = meetKeys(keys);
  for (const [key, was] of memory.held) if (met.held.has(key)) met.held.set(key, was);
  return met;
}

interface Standing {
  down: Vec2;
  grounded: boolean;
}

/** Angle from straight away from the planet, 0 … π. Space is a jump on every side. */
function fromAway(key: Key, down: Vec2): number {
  if (key === "jump") return 0;
  const { x, y } = toBody(down, POINTS[key]);
  return Math.atan2(Math.abs(x), -y);
}

/** The keys pressed since the last step; notes them, and forgets the ones let go. */
function takeFresh({ held }: KeyMemory, keys: MoveKeys, body: Standing | undefined): Key[] {
  const fresh = KEYS.filter((key) => keys[key] && !held.has(key));
  for (const key of held.keys()) if (!keys[key]) held.delete(key);
  for (const key of fresh) {
    const isToward = body !== undefined && Math.PI - fromAway(key, body.down) <= KEY_PRESSES.toward;
    held.set(key, { isToward });
  }
  return fresh;
}

/**
 * Is a fresh press a new jump press? Always on the ground. In the air not while the key that
 * jumped is down and still points away: that is two keys pressed almost together.
 */
function isNewPress({ held, jumpKey }: KeyMemory, { down, grounded }: Standing): boolean {
  if (grounded || jumpKey === null || !held.has(jumpKey)) return true;
  return fromAway(jumpKey, down) > KEY_PRESSES.away.leave;
}

/** The jump button: down from a fresh press away from the planet until that key is let go. */
function readJump(memory: KeyMemory, fresh: readonly Key[], body: Standing | undefined): boolean {
  const pressed = body && fresh.find((key) => fromAway(key, body.down) <= KEY_PRESSES.away.enter);
  if (pressed && isNewPress(memory, body)) {
    memory.jumpKey = pressed;
    // The body only sees a press when the button was up before it.
    memory.isDue = memory.isJumping;
    return !memory.isDue;
  }
  if (memory.isDue) {
    memory.isDue = false;
    return true;
  }
  return memory.jumpKey !== null && memory.held.has(memory.jumpKey);
}

/** The held keys as a stick, and what only keys can tell. */
export interface KeyPush {
  /** All direction keys together, 1 long; 0,0 with none, or with opposite ones. */
  stick: Vec2;
  jump: boolean;
  /**
   * Angle from straight toward the planet of the nearest push that may crouch: one key pressed
   * that way, or all of them together when every one was. Infinity: none.
   */
  toward: number;
}

/** Reads one step's keys. `body`: the blob they steer, if it is in play. */
export function readKeys(memory: KeyMemory, keys: MoveKeys, body: Standing | undefined): KeyPush {
  const fresh = takeFresh(memory, keys, body);
  const jump = readJump(memory, fresh, body);
  memory.isJumping = jump;
  const pushed = (Object.keys(POINTS) as DirectionKey[]).filter(
    (key) => keys[key] && !keys[OPPOSITE[key]]
  );
  const sum = pushed.reduce((to, key) => ({ x: to.x + POINTS[key].x, y: to.y + POINTS[key].y }), {
    x: 0,
    y: 0,
  });
  const length = Math.hypot(sum.x, sum.y) || 1;
  const stick = { x: sum.x / length, y: sum.y / length };
  return {
    stick,
    jump,
    toward: body ? towardOf(memory, pushed, { stick, down: body.down }) : Infinity,
  };
}

function towardOf(
  { held }: KeyMemory,
  pushed: readonly DirectionKey[],
  { stick, down }: { stick: Vec2; down: Vec2 }
): number {
  const may = pushed.filter((key) => held.get(key)?.isToward);
  if (may.length === 0) return Infinity;
  const angles = may.map((key) => Math.PI - fromAway(key, down));
  const all = toBody(down, stick);
  if (may.length === pushed.length) angles.push(Math.atan2(Math.abs(all.x), all.y));
  return Math.min(...angles);
}
