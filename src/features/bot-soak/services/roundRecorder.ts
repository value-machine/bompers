import type { Vec2 } from "@/shared/types/gameGeometry.types";
import { isWeaponItemId } from "@/shared/config/weaponItems";
import type { CombatEvent, RocketKind } from "@/features/combat/api/combatApi";
import { freezerOf } from "@/features/ice/api/iceApi";
import type { GameState } from "@/features/match/api/matchApi";
import type { AttackId, AttackTally, RoundResult } from "@/features/bot-soak/types/botSoak.types";

/**
 * Turns a round's combat events into the balance tallies. It only reads the round: call
 * `beforeStep` and `afterStep` around each `stepGame`. What is not in the events cannot be
 * credited: a push without damage (spawn protection, a rocket jump of one's own, chill) that ends
 * in a fall counts for an earlier attack or for nobody.
 */
export interface RoundRecorder {
  beforeStep: (state: GameState) => void;
  afterStep: (state: GameState) => void;
  tallies: Pick<RoundResult, "attacks" | "pickups" | "alone"> & {
    /** Eliminations by hit or fall that someone else gets the points for. */
    credited: number;
    uncredited: number;
  };
}

type EventOf<T extends CombatEvent["type"]> = Extract<CombatEvent, { type: T }>;

interface Flying {
  id: number;
  kind: RocketKind;
}

interface Memory {
  lastSeq: number;
  rockets: Flying[];
  nextRocketId: number;
  health: Map<number, number>;
  /** The attack behind each slot's last credited hit or freeze. */
  lastAttack: Map<number, AttackId>;
}

const isEvent =
  <T extends CombatEvent["type"]>(type: T) =>
  (event: CombatEvent): event is EventOf<T> =>
    event.type === type;

const launcherOf = (kind: RocketKind): AttackId =>
  kind === "homing" ? "homing-launcher" : "rocket-launcher";

const spot = ({ x, y }: Vec2): string => `${x},${y}`;

/**
 * Which launcher each of this step's explosions came from, by where it went off. Rockets explode
 * in list order, and one fired point blank explodes in the step it is fired, so the candidates are
 * the rockets before the step, then the ones fired in it, less those still flying.
 */
function launchersByExplosion(
  memory: Memory,
  events: readonly CombatEvent[],
  state: GameState
): Map<string, AttackId> {
  const fired = events
    .filter(isEvent("rocketFired"))
    .map((event, i) => ({ id: memory.nextRocketId + i, kind: event.kind }));
  const flying = new Set(state.combat.rockets.map((rocket) => rocket.id));
  const gone = [...memory.rockets, ...fired].filter((rocket) => !flying.has(rocket.id));
  const explosions = events
    .filter(isEvent("explosion"))
    // Only a bomb's blast has no owner.
    .filter((event) => event.byPlayerSlot !== null);
  return new Map(
    explosions.flatMap((event, i) => {
      const rocket = gone[i];
      return rocket ? [[spot(event), launcherOf(rocket.kind)] as const] : [];
    })
  );
}

function attackOf(hit: EventOf<"playerHit">, launchers: ReadonlyMap<string, AttackId>): AttackId {
  switch (hit.source) {
    case "rocket":
      return launchers.get(spot(hit)) ?? "rocket-launcher";
    case "dive":
      return "headbutt";
    case "fire":
      return hit.byPlayerSlot === null ? "burning-ground" : "torch";
    default:
      return hit.source;
  }
}

export function createRoundRecorder(): RoundRecorder {
  const tallies: RoundRecorder["tallies"] = {
    attacks: {},
    pickups: {},
    alone: { falls: 0, crushes: 0 },
    credited: 0,
    uncredited: 0,
  };
  const memory: Memory = {
    lastSeq: 0,
    rockets: [],
    nextRocketId: 1,
    health: new Map(),
    lastAttack: new Map(),
  };

  const tallyOf = (attack: AttackId): AttackTally =>
    (tallies.attacks[attack] ??= { hits: 0, damage: 0, knockouts: 0, knockedOff: 0 });

  const recordHit = (hit: EventOf<"playerHit">, attack: AttackId, shatter: number): void => {
    const lost = (memory.health.get(hit.victimSlot) ?? hit.healthLeft) - hit.healthLeft;
    // The block's extra chunk is the freeze ray's work; the rest is what broke it.
    const frost = hit.bonus ? Math.min(lost, shatter) : 0;
    const tally = tallyOf(attack);
    tally.hits += 1;
    tally.damage += lost - frost;
    if (hit.bonus) {
      tallyOf("freeze-ray").hits += 1;
      tallyOf("freeze-ray").damage += frost;
    }
    memory.health.set(hit.victimSlot, hit.healthLeft);
    // As combat does: only another player's hit takes over the credit for a later fall.
    if (hit.byPlayerSlot !== null && hit.byPlayerSlot !== hit.victimSlot) {
      memory.lastAttack.set(hit.victimSlot, attack);
    }
    if (hit.healthLeft === 0) tally.knockouts += 1;
  };

  const recordElimination = (out: EventOf<"playerEliminated">, scores: boolean): void => {
    const credited = out.byPlayerSlot !== null && out.byPlayerSlot !== out.victimSlot;
    if (scores) tallies[credited ? "credited" : "uncredited"] += 1;
    const byPlace = out.cause === "out-of-bounds" || out.cause === "crush";
    const attack = memory.lastAttack.get(out.victimSlot);
    if (byPlace && credited && attack) tallyOf(attack).knockedOff += 1;
    if (byPlace && !credited) tallies.alone[out.cause === "crush" ? "crushes" : "falls"] += 1;
    memory.lastAttack.delete(out.victimSlot);
  };

  /** As the match does: a standing block's freezer holds the credit, until a hit takes it over. */
  const recordFreezes = ({ ice, players }: GameState): void => {
    for (const player of players) {
      const bySlot = freezerOf(ice, player);
      if (bySlot === null || bySlot === player.slot) continue;
      memory.lastAttack.set(player.slot, "freeze-ray");
    }
  };

  const recordPickup = ({ itemId }: EventOf<"pickupCollected">): void => {
    if (isWeaponItemId(itemId)) tallies.pickups[itemId] = (tallies.pickups[itemId] ?? 0) + 1;
  };

  return {
    tallies,
    beforeStep: ({ combat }) => {
      memory.rockets = combat.rockets.map(({ id, kind }) => ({ id, kind }));
      memory.nextRocketId = combat.nextEntityId;
      for (const fighter of combat.fighters.values()) {
        memory.health.set(fighter.slot, fighter.health);
      }
    },
    afterStep: (state) => {
      recordFreezes(state);
      const events = state.combat.events.filter((event) => event.seq > memory.lastSeq);
      if (events.length === 0) return;
      const launchers = launchersByExplosion(memory, events, state);
      for (const event of events) {
        if (event.type === "playerHit") {
          recordHit(event, attackOf(event, launchers), state.tunables.ice.blob.shatterDamage);
        } else if (event.type === "playerEliminated") {
          // Knockouts in a tie's duel give no points.
          recordElimination(event, event.timeSeconds < (state.round.duel?.startedAt ?? Infinity));
        }
        if (event.type === "pickupCollected") recordPickup(event);
        memory.lastSeq = event.seq;
      }
    },
  };
}
