import type { Vec2 } from "@/shared/types/gameGeometry.types";
import { hurtCenter } from "@/features/player/api/playerApi";
import {
  groundPlaces,
  landingBelow,
  type RouteMap,
} from "@/features/way-finding/api/wayFindingApi";
import type { BotSelf, BotView } from "@/features/bots/services/botView";
import { weaponUse } from "@/features/bots/services/botWeapons";
import type { BotGoal, BotMemory, SeenRival, Sighting } from "@/features/bots/types/bots.types";

/**
 * What a bot is after: the thing that is worth most for the time it takes to reach. Pickups and
 * crates are in plain sight, so it knows them at once; rivals it knows from its last sighting.
 */

/** Worth in seconds of travel: it goes this much out of its way for each. */
const WORTH = {
  weapon: 4,
  orb: 2,
  healthPerChunk: 1.2,
  armedFight: 2.5,
  unarmedFight: 1,
  refuge: 1,
} as const;
/** A goal it already has is worth this much more, so it does not dither between two. */
const KEEP_WORTH = 0.4;
/** On a survival round a rival this far off is no worry. */
const SAFE_DISTANCE = 450;
/** It waits at least this far aside of a falling bomb's line. */
const BOMB_BERTH = 120;
/** Stand-off places stay this far inside the level's sides. */
const EDGE_MARGIN = 40;

interface Wish extends BotGoal {
  worth: number;
}

/** On a survival round the more it is hurt, the less a fight or a contested crate is worth. */
const daring = (view: BotView, { fighter }: BotSelf): number =>
  view.bombs ? fighter.health / view.tunables.combat.maxHealth : 1;

const crateWishes = (view: BotView, self: BotSelf): Wish[] =>
  self.fighter.weapon
    ? []
    : view.collectibles.crates.list.flatMap((crate) => {
        // A crate that still falls it waits for where it will land.
        const at = crate.grounded ? crate : landingBelow(view.arena.terrain, crate);
        if (!at) return [];
        const worth = WORTH.weapon * daring(view, self);
        const middle = { x: at.x, y: at.y - 10 };
        return [{ key: `crate:${crate.id}`, at: middle, touch: true, worth }];
      });

const orbWishes = (view: BotView): Wish[] =>
  // Survival counts seconds survived only.
  view.bombs
    ? []
    : view.collectibles.orbs.map((orb) => ({
        key: `orb:${orb.id}`,
        at: { x: orb.x, y: orb.restY },
        touch: true,
        worth: WORTH.orb,
      }));

function healthWishes(view: BotView, self: BotSelf): Wish[] {
  const missing = view.tunables.combat.maxHealth - self.fighter.health;
  if (missing <= 0) return [];
  return view.fixedPickups
    .filter((pickup) => pickup.itemId === "health" && pickup.respawnTimer <= 0)
    .map((pickup) => ({
      key: `health:${pickup.pointIndex}`,
      at: { x: pickup.x, y: pickup.y },
      touch: true,
      worth: WORTH.healthPerChunk * missing,
    }));
}

/** Where it wants to stand to fight `rival`: at its weapon's range, on its own side. */
function fightingPlace(
  view: BotView,
  self: BotSelf,
  at: { rival: SeenRival; standOff: number }
): Vec2 {
  const { rival, standOff } = at;
  const use = weaponUse(view.tunables, self.fighter.weapon?.itemId ?? null);
  const distance = use.near + (use.far - use.near) * standOff;
  const side = self.player.x < rival.x ? -1 : 1;
  const { x, w } = view.arena.level.bounds;
  const fits = (place: number): boolean => place > x + EDGE_MARGIN && place < x + w - EDGE_MARGIN;
  const own = rival.x + side * distance;
  return { x: fits(own) ? own : rival.x - side * distance, y: rival.y };
}

const rivalWishes = (
  view: BotView,
  self: BotSelf,
  seen: { sighting: Sighting | null; standOff: number }
): Wish[] =>
  // Survival is about staying in: without a weapon it does not go looking for a fight.
  (view.bombs && !self.fighter.weapon ? [] : (seen.sighting?.rivals ?? [])).map((rival) => ({
    key: `rival:${rival.slot}`,
    at: fightingPlace(view, self, { rival, standOff: seen.standOff }),
    touch: false,
    worth: self.fighter.weapon ? WORTH.armedFight * daring(view, self) : WORTH.unarmedFight,
  }));

/**
 * On a survival round: the place to wait for the next bomb. Broad ground, away from rivals, not
 * under a falling bomb, and not far.
 */
function refugeWishes(
  view: BotView,
  self: BotSelf,
  mind: { sighting: Sighting | null; map: RouteMap }
): Wish[] {
  if (!view.bombs) return [];
  const { list } = view.bombs;
  const { height, runSpeed } = view.tunables.player;
  const rivals = mind.sighting?.rivals ?? [];
  let best: { at: Vec2; score: number } | null = null;
  for (const { x, y, breadth } of groundPlaces(mind.map)) {
    const nearest = Math.min(...rivals.map((rival) => Math.hypot(rival.x - x, rival.y - y)));
    const clear = Math.min(1, nearest / SAFE_DISTANCE);
    const isBombed = list.some((bomb) => bomb.y < y && Math.abs(bomb.x - x) < BOMB_BERTH);
    const far = Math.hypot(self.player.x - x, self.player.y - y) / runSpeed;
    const score = clear * 2 + breadth * 2 - far * 0.5 - (isBombed ? 2 : 0);
    if (!best || score > best.score) best = { at: { x, y: y - height / 2 }, score };
  }
  return best ? [{ key: "refuge", at: best.at, touch: false, worth: WORTH.refuge }] : [];
}

/** The goal worth most for its travel time; its own place when there is nothing to want. */
export function chooseGoal(
  view: BotView,
  self: BotSelf,
  mind: Pick<BotMemory, "standOff" | "goal" | "givenUp"> & {
    sighting: Sighting | null;
    map: RouteMap;
    /** Seconds to a goal by the way it would take. */
    secondsTo: (goal: BotGoal) => number;
  }
): BotGoal {
  const from = hurtCenter(self.player);
  const wishes = [
    ...crateWishes(view, self),
    ...orbWishes(view),
    ...healthWishes(view, self),
    ...rivalWishes(view, self, mind),
    ...refugeWishes(view, self, mind),
  ];
  const isGivenUp = (key: string): boolean =>
    mind.givenUp.some((lost) => lost.key === key && lost.until > view.timeSeconds);
  let best: BotGoal = { key: "stay", at: from, touch: false };
  let bestValue = -Infinity;
  for (const { worth, ...goal } of wishes) {
    if (isGivenUp(goal.key)) continue;
    const kept = goal.key === mind.goal?.key ? KEEP_WORTH : 0;
    const value = worth + kept - mind.secondsTo(goal);
    if (value > bestValue) [best, bestValue] = [goal, value];
  }
  return best;
}
