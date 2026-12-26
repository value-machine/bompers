import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import { isSolidAt, type TerrainGrid } from "@/features/arena/api/arenaApi";
import { isInDrain, toBody } from "@/shared/utils/localDown";
import { hasPlanets, pullAt } from "@/features/way-finding/services/planetGround";
import {
  placesAt,
  resetPlace,
  ridePlace,
  seenAt,
  type Place,
  type RouteMap,
} from "@/features/way-finding/services/routePlaces";
import type { Footing, Forecast } from "@/features/way-finding/types/wayFinding.types";

/**
 * How long the way to a goal is from every place on the route map: one search from the goal
 * outward, kept while the map stays the same. A bot then only asks which of its moves ends at the
 * place with the shortest way left.
 */

/** Climbing and dropping speeds behind `travelSeconds`, units / s. */
const CLIMB_SPEED = 350;
const DROP_SPEED = 1500;
/** A pickup is reached from places this near: a run and a jump. */
const REACH = { aside: 110, above: 250, below: 40 } as const;
/** From a point on a stream a pickup on it is reached this far ahead, and this near its line. */
const RIDE_REACH = { behind: 10, ahead: 130, aside: 45 } as const;
/** A place to stand counts as that place within this distance. */
const STAND_REACH = 40;
/** Seconds between two readings of a map that is changing. */
const REFRESH_SECONDS = 0.25;
const SIGHT_STEP = 8;

export interface RouteGoal {
  /** A pickup's centre, or a body centre to stand at. */
  at: Vec2;
  /** Passing through is enough. */
  touch: boolean;
}

/** The ways to one goal. */
export interface Route {
  /** Seconds from a place to stand; null when no way is known. */
  from: (footing: Footing) => number | null;
  /** Seconds left after a move ended there; null when no way is known. */
  after: (end: Forecast) => number | null;
  /** Seconds from a ride, the body's middle at `middle`; null when no way is known. */
  riding: (middle: Vec2) => number | null;
}

/** A rough "how long from here to there" as the crow runs and climbs; between planets, as it flies. */
export function travelSeconds(from: Vec2, to: Vec2, { player, world }: GameTunables): number {
  const { runSpeed } = player;
  if (hasPlanets(world)) return Math.hypot(to.x - from.x, to.y - from.y) / runSpeed;
  const climb = from.y - to.y;
  return (
    Math.abs(to.x - from.x) / runSpeed + (climb > 0 ? climb / CLIMB_SPEED : -climb / DROP_SPEED)
  );
}

interface Reading {
  version: number;
  at: number;
  /** Links the other way round: who leads to each place. */
  incoming: { from: number; cost: number }[][];
  routes: Map<string, Float64Array>;
}

const readings = new WeakMap<RouteMap, Reading>();

/** The map as it was read last: fresh when it changed, but not more often than it helps. */
function readingOf(map: RouteMap): Reading {
  const known = readings.get(map);
  if (known) {
    const isNew = map.version !== known.version && map.workedAt - known.at >= REFRESH_SECONDS;
    if (!isNew) return known;
  }
  const incoming: Reading["incoming"] = map.places.map(() => []);
  map.places.forEach((place, from) => {
    if (!place.alive) return;
    for (const { to, cost } of place.links) {
      if (map.places[to]!.alive) incoming[to]!.push({ from, cost });
    }
  });
  const reading = { version: map.version, at: map.workedAt, incoming, routes: new Map() };
  readings.set(map, reading);
  return reading;
}

function isInSight(map: RouteMap, from: Vec2, to: Vec2): boolean {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / SIGHT_STEP);
  for (let i = 1; i < steps; i += 1) {
    const k = i / steps;
    const at = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
    if (isSolidAt(map.still, at.x, at.y)) return false;
  }
  return true;
}

const bodyCentre = (map: RouteMap, { x, y, down }: Place): Vec2 => {
  const half = map.tunables.player.height / 2;
  return { x: x - down.x * half, y: y - down.y * half };
};

/** A ride from this point of a stream comes past `at` before the next one. */
function isFlownThrough(map: RouteMap, place: Place, at: Vec2): boolean {
  const middle = bodyCentre(map, place);
  const { way } = place.ride!;
  const by = { x: at.x - middle.x, y: at.y - middle.y };
  const along = by.x * way.x + by.y * way.y;
  const aside = Math.abs(by.x * way.y - by.y * way.x);
  return along > -RIDE_REACH.behind && along < RIDE_REACH.ahead && aside < RIDE_REACH.aside;
}

/** The places a goal is reached from. */
function placesBy(map: RouteMap, { at, touch }: RouteGoal): number[] {
  const near = touch ? REACH : { aside: STAND_REACH, above: STAND_REACH, below: STAND_REACH };
  const isRound = hasPlanets(map.tunables.world);
  const reached: number[] = [];
  let nearest = { index: -1, distance: Infinity };
  map.places.forEach((place, index) => {
    if (place.ride && touch && isFlownThrough(map, place, at)) reached.push(index);
    if (!place.alive || place.reset || place.ride || place.part >= 0) return;
    const centre = bodyCentre(map, place);
    const by = toBody(place.down, { x: at.x - centre.x, y: at.y - centre.y });
    const up = -by.y;
    const aside = Math.abs(by.x);
    // Up and aside say little about the far side of a planet.
    const distance = isRound ? Math.hypot(by.x, by.y) : aside + Math.abs(up) * 1.5;
    const isNear = aside <= near.aside && up <= near.above && up >= -near.below;
    if (isNear && isInSight(map, centre, at)) reached.push(index);
    if (distance < nearest.distance) nearest = { index, distance };
  });
  return reached.length > 0 || nearest.index < 0 ? reached : [nearest.index];
}

/** Seconds from every place to the goal (Infinity: no way), from the goal outward. */
function searchFrom(map: RouteMap, reading: Reading, goal: RouteGoal): Float64Array {
  const seconds = new Float64Array(reading.incoming.length).fill(Infinity);
  const queue: number[] = [];
  for (const index of placesBy(map, goal)) {
    if (index >= seconds.length) continue;
    seconds[index] = travelSeconds(bodyCentre(map, map.places[index]!), goal.at, map.tunables);
    queue.push(index);
  }
  for (let i = 0; i < queue.length; i += 1) {
    const to = queue[i]!;
    for (const { from, cost } of reading.incoming[to]!) {
      const way = seconds[to]! + cost;
      if (way >= seconds[from]! - 1e-9) continue;
      seconds[from] = way;
      queue.push(from);
    }
  }
  return seconds;
}

const finite = (seconds: number): number | null => (Number.isFinite(seconds) ? seconds : null);

/** The ways to `goal` over the map as it is now. */
export function routeTo(map: RouteMap, goal: RouteGoal): Route {
  const reading = readingOf(map);
  const key = `${Math.round(goal.at.x / 8)}:${Math.round(goal.at.y / 8)}:${goal.touch}`;
  let seconds = reading.routes.get(key);
  if (!seconds) {
    seconds = searchFrom(map, reading, goal);
    reading.routes.set(key, seconds);
  }
  const known = seconds;
  const { runSpeed } = map.tunables.player;
  const from = (footing: Footing): number | null => {
    let best = Infinity;
    for (const index of placesAt(map, footing)) {
      const walk = Math.abs(seenAt(map.places[index]!, footing).x) / runSpeed;
      best = Math.min(best, (known[index] ?? Infinity) + walk);
    }
    return finite(best);
  };
  const riding = (middle: Vec2): number | null => {
    const place = ridePlace(map, middle);
    return place === null ? null : finite(known[place] ?? Infinity);
  };
  return {
    from,
    riding,
    after: ({ footing, reset, ride }) => {
      if (footing) return from(footing);
      if (ride) return riding(ride);
      const place = reset && resetPlace(map, reset);
      return place === null ? null : finite(known[place] ?? Infinity);
    },
  };
}

/** Around planets a fall is followed for this far, world units. */
const FALL_REACH = 3000;

/** Where a drop let go at `at` lands: it follows the pull, as `fallStep` does. Null down a drain. */
function landingAround(terrain: TerrainGrid, from: Vec2, world: World): Vec2 | null {
  const stride = terrain.cellSize;
  let at = { x: from.x, y: from.y };
  for (let gone = 0; gone < FALL_REACH; gone += stride) {
    if (isInDrain(world, at)) return null;
    const down = pullAt(world, at);
    const next = { x: at.x + down.x * stride, y: at.y + down.y * stride };
    if (isSolidAt(terrain, next.x, next.y)) return at;
    at = next;
  }
  return null;
}

type World = GameTunables["world"];

/** The ground a thing falling at `at` lands on; null when there is none. */
export function landingBelow(terrain: TerrainGrid, at: Vec2, world: World): Vec2 | null {
  if (hasPlanets(world)) return landingAround(terrain, at, world);
  const size = terrain.cellSize;
  const bottom = terrain.heightCells * size;
  for (let y = Math.max(0, at.y); y < bottom; y += size) {
    if (isSolidAt(terrain, at.x, y)) return { x: at.x, y: Math.floor(y / size) * size };
  }
  return null;
}
