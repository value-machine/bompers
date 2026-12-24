import type { Vec2 } from "@/shared/types/gameGeometry.types";
import { helmetPoint } from "@/features/combat/api/combatApi";
import { isFrozen } from "@/features/ice/api/iceApi";
import { hasClearLine, type BotSelf, type BotView } from "@/features/bots/services/botView";
import { canDive, diveIsLethal } from "@/features/bots/services/botMoves";
import { weaponUse, type WeaponUse } from "@/features/bots/services/botWeapons";
import type { BotMemory } from "@/features/bots/services/botMemory";
import type { SeenRival, Sighting } from "@/features/bots/types/bots.types";

/**
 * Aim and trigger. The bot aims at where it believes its nearest visible rival is (seen late,
 * led by its skill, off by its aim error) and fires inside its weapon's own range. A frozen rival
 * it headbutts instead of freezing it longer: that breaks the block for an extra chunk.
 */
export interface Attack {
  /** Unit aim, or null when it sees nobody. */
  aim: Vec2 | null;
  fire: boolean;
  /** Headbutt this way through the jump button, in the air (armed, so fire would shoot). */
  bash: Vec2 | null;
  /** A shot or headbutt went off: the trigger rests a while. */
  fired: boolean;
  /** It has a rival in range and in sight. */
  engaged: boolean;
}

const NO_ATTACK: Attack = { aim: null, fire: false, bash: null, fired: false, engaged: false };
/** Leads a rival's rise or fall by less than its run: gravity turns it soon. */
const VERTICAL_LEAD = 0.5;

interface Target {
  rival: SeenRival;
  distance: number;
  direction: Vec2;
}

const turned = ({ x, y }: Vec2, angle: number): Vec2 => ({
  x: x * Math.cos(angle) - y * Math.sin(angle),
  y: x * Math.sin(angle) + y * Math.cos(angle),
});

/** A blinking blob (spawn protection) takes no damage: everyone can see that, and waits. */
const isProtected = (view: BotView, slot: number): boolean =>
  [...view.combat.fighters.values()].some(
    (fighter) => fighter.slot === slot && fighter.invulnerableUntil > view.timeSeconds
  );

/** The nearest rival it believes it could hit from here, aimed at with its skill. */
function pickTarget(
  view: BotView,
  from: Vec2,
  seen: { sighting: Sighting; use: WeaponUse; memory: BotMemory }
): Target | null {
  const { sighting, use, memory } = seen;
  const late = view.timeSeconds - sighting.at;
  let best: Target | null = null;
  for (const rival of sighting.rivals) {
    if (isProtected(view, rival.slot)) continue;
    const away = Math.hypot(rival.x - from.x, rival.y - from.y);
    const lead = (late + (use.shotSpeed ? away / use.shotSpeed : 0)) * memory.profile.leadShare;
    const at = { x: rival.x + rival.vx * lead, y: rival.y + rival.vy * lead * VERTICAL_LEAD };
    const distance = Math.hypot(at.x - from.x, at.y - from.y);
    if (distance < 1 || (best && distance >= best.distance)) continue;
    if (!hasClearLine(view.arena.terrain, from, rival)) continue;
    const direction = { x: (at.x - from.x) / distance, y: (at.y - from.y) / distance };
    best = { rival, distance, direction: turned(direction, memory.aimError) };
  }
  return best;
}

const rivalIsFrozen = (view: BotView, slot: number): boolean =>
  view.players.some((player) => player.slot === slot && isFrozen(view.ice, player));

/** A headbutt at the target now: ready, the trigger rested, and it does not carry it off the map. */
const mayHeadbutt = (
  view: BotView,
  self: BotSelf,
  at: { target: Target; memory: BotMemory }
): boolean =>
  view.timeSeconds >= at.memory.triggerAt &&
  at.target.distance <= weaponUse(view.tunables, null).reach &&
  canDive(view, self.player) &&
  !diveIsLethal(view, self.player, at.target.direction);

function pullTrigger(
  view: BotView,
  self: BotSelf,
  at: { target: Target; use: WeaponUse; memory: BotMemory }
): Pick<Attack, "fire" | "bash" | "fired"> {
  const { target, use, memory } = at;
  const { fighter } = self;
  const inReach = target.distance <= use.reach;
  if (!fighter.weapon) {
    const fire = !fighter.prevFire && mayHeadbutt(view, self, at);
    return { fire, bash: null, fired: fire };
  }
  if (use.held) {
    const frozen = rivalIsFrozen(view, target.rival.slot);
    const bash = frozen && mayHeadbutt(view, self, at) ? target.direction : null;
    return { fire: inReach && !frozen, bash, fired: bash !== null };
  }
  const ready = fighter.attackCooldown <= 0 && !fighter.prevFire;
  const fire = inReach && ready && view.timeSeconds >= memory.triggerAt;
  return { fire, bash: null, fired: fire };
}

/** This step's aim and trigger. */
export function chooseAttack(
  view: BotView,
  self: BotSelf,
  mind: { sighting: Sighting | null; memory: BotMemory }
): Attack {
  const { sighting, memory } = mind;
  if (!sighting) return NO_ATTACK;
  const use = weaponUse(view.tunables, self.fighter.weapon?.itemId ?? null);
  const target = pickTarget(view, helmetPoint(self.player), { sighting, use, memory });
  if (!target) return NO_ATTACK;
  return {
    aim: target.direction,
    engaged: target.distance <= use.reach,
    ...pullTrigger(view, self, { target, use, memory }),
  };
}
