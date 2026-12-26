import type { Vec2 } from "@/shared/types/gameGeometry.types";
import { toBody } from "@/shared/utils/localDown";
import { hurtCenter } from "@/features/player/api/playerApi";
import {
  alongGround,
  hasPlanets,
  landingBelow,
  pullAt,
} from "@/features/way-finding/api/wayFindingApi";
import type { BotSelf, BotView } from "@/features/bots/services/botView";
import { weaponUse } from "@/features/bots/services/botWeapons";
import type { BotMemory } from "@/features/bots/services/botMemory";
import type { BotGoal, SeenRival, Sighting } from "@/features/bots/types/bots.types";

/**
 * What a bot is after: the thing that is worth most for the time it takes to reach. Pickups and
 * crates are in plain sight, so it knows them at once; rivals it knows from its last sighting.
 */

/** Worth in seconds of travel: it goes this much out of its way for each. */
const WORTH = {
  weapon: 4,
  orb: 2.75,
  healthPerChunk: 1.2,
  armedFight: 2.5,
  unarmedFight: 1,
  refuge: 1,
} as const;
/** A goal it already has is worth this much more, so it does not dither between two. */
const KEEP_WORTH = 0.4;
/** Stand-off places stay this far inside the level's sides. */
const EDGE_MARGIN = 40;

interface Wish extends BotGoal {
  worth: number;
}

const crateWishes = (view: BotView, self: BotSelf): Wish[] =>
  self.fighter.weapon
    ? []
    : view.collectibles.crates.list.flatMap((crate) => {
        // A crate that still falls it waits for where it will land.
        const { world } = view.tunables;
        // One that floats in a stream it goes after where it is: a rider is faster.
        const { floatedSeconds = Infinity } = crate;
        const isAtRest = crate.grounded || floatedSeconds < world.stream.crateSeconds;
        const at = isAtRest ? crate : landingBelow(view.arena.terrain, crate, world);
        if (!at) return [];
        const down = hasPlanets(world) ? pullAt(world, at) : { x: 0, y: 1 };
        const middle = { x: at.x - down.x * 10, y: at.y - down.y * 10 };
        return [{ key: `crate:${crate.id}`, at: middle, touch: true, worth: WORTH.weapon }];
      });

const orbWishes = (view: BotView): Wish[] =>
  // Survival counts seconds survived only.
  view.bombs
    ? []
    : view.collectibles.orbs.map((orb) => ({
        key: `orb:${orb.id}`,
        at: orb.rest,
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
  const { world } = view.tunables;
  if (hasPlanets(world)) {
    const away = { x: self.player.x - rival.x, y: self.player.y - rival.y };
    const isLeft = toBody(pullAt(world, rival), away).x < 0;
    return alongGround(world, rival, isLeft ? -distance : distance);
  }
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
  (seen.sighting?.rivals ?? []).map((rival) => ({
    key: `rival:${rival.slot}`,
    at: fightingPlace(view, self, { rival, standOff: seen.standOff }),
    touch: false,
    worth: self.fighter.weapon ? WORTH.armedFight : WORTH.unarmedFight,
  }));

/** The goal worth most for its travel time; its own place when there is nothing to want. */
export function chooseGoal(
  view: BotView,
  self: BotSelf,
  mind: Pick<BotMemory, "standOff" | "goal" | "givenUp"> & {
    sighting: Sighting | null;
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
