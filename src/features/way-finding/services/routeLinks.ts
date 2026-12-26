import type { Vec2 } from "@/shared/types/gameGeometry.types";
import { motionPose, posePoint } from "@/shared/utils/levelMotion";
import { boxShapeVersion, type MoverBody, type SampleBox } from "@/features/arena/api/arenaApi";
import type { ForecastWorld, MovingPart } from "@/features/way-finding/services/forecastRun";
import { forecastMove } from "@/features/way-finding/services/moveForecast";
import {
  NEAR_MISS_COST,
  STILL,
  aimedOn,
  airDivePlans,
  airPlans,
  jumpPlans,
  ridePlans,
} from "@/features/way-finding/services/movePlans";
import { partsNear, sweepOf } from "@/features/way-finding/services/partForecast";
import { hasPlanets } from "@/features/way-finding/services/planetGround";
import {
  COLUMN,
  SAME_LEVEL,
  arrivalOf,
  placeBeside,
  type Place,
  type RouteMap,
} from "@/features/way-finding/services/routePlaces";
import type {
  Forecast,
  ForecastStart,
  PlanChoice,
} from "@/features/way-finding/types/wayFinding.types";

/**
 * The links of the route map: from one place, every move a player could make, forecast, and the
 * place each one ends at. Written as generators that stop after every forecast, so the map can
 * spread the work over sim steps.
 */

/** Neighbours with less of a step than this are walked between. */
const WALK_STEP = 16;

/** A walk off a ledge: the stick is held this long. */
const WALK_OFF_SECONDS = 0.45;

/** Moments of a part's round at which boarding and leaving it are tried. */
const PART_MOMENTS = 8;

/** Other parts this near a flight onto or off a part are flown through too. */
const PART_RANGE = 420;

/**
 * A part is boarded from places this near its way; from farther only off a ledge (with ground
 * between them the blob walks closer first), and never from beyond one jump and headbutt.
 */
const BOARDING_GAP = 110;

const LEDGE_GAP = 420;

/** The links found so far from one place: the cheapest way to each other place. */
class LinkBook {
  readonly best = new Map<number, number>();
  box: SampleBox | null = null;
  constructor(
    private readonly from: number,
    private readonly cellSize: number,
    /** Samples looked at below the feet: around planets a body's head may be there. */
    private readonly below: number
  ) {}

  add(to: number | null, cost: number): void {
    if (to === null || to === this.from) return;
    this.best.set(to, Math.min(cost, this.best.get(to) ?? Infinity));
  }

  /** The flight's samples count as looked at: a change there makes the links stale. */
  cover({ span }: Forecast): void {
    const at = (value: number): number => Math.floor(value / this.cellSize);
    const { box } = this;
    this.box = {
      minX: Math.min(box?.minX ?? Infinity, at(span.minX) - 6),
      minY: Math.min(box?.minY ?? Infinity, at(span.minY) - 10),
      maxX: Math.max(box?.maxX ?? -Infinity, at(span.maxX) + 6),
      maxY: Math.max(box?.maxY ?? -Infinity, at(span.maxY) + this.below),
    };
  }
}

const worldAt = (
  map: RouteMap,
  { startsAt, ...rest }: Pick<ForecastWorld, "parts" | "resets"> & { startsAt: number }
): ForecastWorld => ({
  terrain: map.still,
  killZone: map.killZone,
  tunables: map.tunables,
  grip: 1,
  chill: 0,
  safeFor: 0,
  poses: { startsAt, steps: [] },
  ...rest,
});

/** Seconds a move takes, and what its landing risks. */
const costOf = (end: Forecast, effort: number): number =>
  effort + end.seconds + (end.nearMiss ? NEAR_MISS_COST : 0);

const NOWHERE: Vec2 = { x: 0, y: 0 };

/** Moments after a reset at which it may headbutt on. */
const AIR_DIVE_WAITS = [0, 0.18] as const;

/** A run-up to the move: there is ground behind the place to run on. */
function runUp(map: RouteMap, place: Place, moveX: number): number {
  const behind = placeBeside(map, place, { side: -Math.sign(moveX), step: SAME_LEVEL });
  return moveX !== 0 && behind !== null ? moveX * map.tunables.player.runSpeed : 0;
}

const walkOff = (moveX: number): PlanChoice => ({
  plan: { ...STILL, moveX, walkSeconds: WALK_OFF_SECONDS },
  effort: 0,
});

/** Walks to the neighbours, and the sides that have none. */
function linkNeighbours(map: RouteMap, place: Place, book: LinkBook): number[] {
  return [-1, 1].filter((side) => {
    const next = placeBeside(map, place, { side, step: WALK_STEP });
    if (next === null) return true;
    book.add(next, COLUMN / map.tunables.player.runSpeed);
    return false;
  });
}

interface Flight extends PlanChoice {
  start: ForecastStart;
}

/** Moves off static ground, moving parts left out. */
function flightsFrom(map: RouteMap, place: Place, openSides: readonly number[]): Flight[] {
  const { x, y, down } = place;
  const feet = { x, y, down, vx: 0, vy: 0, grounded: true };
  const plans = [
    ...openSides.map(walkOff),
    ...jumpPlans(feet, { tunables: map.tunables, resets: map.resets, dive: true }),
  ];
  return plans.map((choice) => ({
    ...choice,
    start: { ...feet, vx: runUp(map, place, choice.plan.moveX) },
  }));
}

function* linkFlights(map: RouteMap, flights: readonly Flight[], book: LinkBook): Generator<void> {
  const world = worldAt(map, { parts: [], startsAt: 0, resets: map.resets });
  for (const { start, plan, effort } of flights) {
    const end = forecastMove(start, plan, { world, watch: NOWHERE });
    book.cover(end);
    // At a reset it goes on as soon as it can headbutt; the way there is not in `seconds`.
    book.add(arrivalOf(map, end), costOf(end, effort));
    yield;
  }
}

/** Moves worth trying onto or off a moving part. */
function partPlans(map: RouteMap, feet: ForecastStart, toward: readonly number[]): PlanChoice[] {
  const all = jumpPlans(feet, { tunables: map.tunables, resets: [], dive: true });
  const jumps = all.filter(({ plan }) => plan.jumpHold > 0.5 && !plan.climbs);
  return [...[-1, 1].map(walkOff), ...jumps].filter(
    ({ plan }) => plan.moveX === 0 || toward.includes(Math.sign(plan.moveX))
  );
}

/** Rides found so far: the quickest move to each place, and the moments at which one works. */
type Rides = Map<number, { cost: number; moments: Set<number> }>;

function noteRide(rides: Rides, to: number, at: { cost: number; moment: number }): void {
  const known = rides.get(to) ?? { cost: Infinity, moments: new Set() };
  known.cost = Math.min(known.cost, at.cost);
  known.moments.add(at.moment);
  rides.set(to, known);
}

interface RideSearch {
  /** Seconds of one round of the part. */
  period: number;
  parts: readonly MovingPart[];
  /** Where the blob starts and what it may do, that long into the part's round. */
  plansAt: (seconds: number) => { start: ForecastStart; plans: readonly PlanChoice[] };
  /** The arrivals that are rides (onto the part, or off it). */
  counts: (to: number) => boolean;
}

/**
 * Links that need a moving part, tried at several moments of its round. A move that works at some
 * of them costs the average wait for the next one on top.
 */
function* linkByPart(map: RouteMap, book: LinkBook, search: RideSearch): Generator<void> {
  const rides: Rides = new Map();
  for (let moment = 0; moment < PART_MOMENTS; moment += 1) {
    const startsAt = (search.period * moment) / PART_MOMENTS;
    const { start, plans } = search.plansAt(startsAt);
    const world = worldAt(map, { parts: search.parts, startsAt, resets: [] });
    for (const { plan, effort } of plans) {
      const end = forecastMove(start, plan, { world, watch: NOWHERE });
      book.cover(end);
      const to = arrivalOf(map, end);
      const isRide = to !== null && search.counts(to);
      if (isRide) noteRide(rides, to, { cost: costOf(end, effort), moment });
      yield;
    }
  }
  for (const [to, { cost, moments }] of rides) {
    book.add(to, cost + (search.period * (1 - moments.size / PART_MOMENTS)) / 2);
  }
}

/** How far aside of a place a part's way passes: 0 over or under it, + right, − left. */
function gapTo(body: MoverBody, x: number): number {
  const { x: left, w } = sweepOf(body);
  return x < left ? left - x : Math.min(0, left + w - x);
}

/** Ways onto each moving part that passes by a static place. */
function* linkBoarding(
  map: RouteMap,
  place: Place,
  at: { book: LinkBook; openSides: readonly number[] }
): Generator<void> {
  const parts = partsNear(map.terrain.movers, place, PART_RANGE);
  for (const { index, body } of parts) {
    if ((map.onParts[index] ?? []).length === 0) continue;
    const gap = gapTo(body, place.x);
    const side = Math.sign(gap);
    if (Math.abs(gap) > (at.openSides.includes(side) ? LEDGE_GAP : BOARDING_GAP)) continue;
    const feet = { x: place.x, y: place.y, vx: 0, vy: 0, grounded: true };
    const plans = partPlans(map, feet, side === 0 ? [-1, 1] : [side]);
    yield* linkByPart(map, at.book, {
      period: body.motion.periodS,
      parts,
      plansAt: () => ({ start: feet, plans }),
      counts: (to) => map.places[to]!.part === index,
    });
  }
}

/** Where a place is at sim time `seconds`: it moves with its part. */
function posedPlace(map: RouteMap, place: Place, seconds: number): Vec2 {
  const body = map.terrain.movers[place.part];
  if (!body) return { x: place.x, y: place.y };
  const { x, y } = posePoint(motionPose(body.motion, seconds), body.pivot, place);
  return { x, y };
}

/** Ways off a moving part, from a place on it. */
function linkLeaving(map: RouteMap, place: Place, book: LinkBook): Generator<void> {
  const body = map.terrain.movers[place.part]!;
  const parts = partsNear(map.terrain.movers, body.pivot, PART_RANGE);
  return linkByPart(map, book, {
    period: body.motion.periodS,
    parts,
    plansAt: (seconds) => {
      const at = posedPlace(map, place, seconds);
      const start = { ...at, vx: 0, vy: 0, grounded: true };
      return { start, plans: partPlans(map, start, [-1, 1]) };
    },
    counts: (to) => map.places[to]!.part !== place.part,
  });
}

/** Out of a stream from one of its points, and on along it. */
function* linkRide(
  map: RouteMap,
  at: { place: Place; state: ForecastStart },
  book: LinkBook
): Generator<void> {
  const { place, state } = at;
  const flights = ridePlans(state, map.tunables).map((choice) => ({ ...choice, start: state }));
  const index = map.places.indexOf(place);
  const points = map.onStreams.find((line) => line.includes(index)) ?? [];
  const next = points[points.indexOf(index) + 1] ?? (points.length > 2 ? points[0] : undefined);
  const { closed, speed } = nextStream(map, points);
  if (next !== undefined && (closed || next !== points[0])) {
    const { x, y } = map.places[next]!;
    book.add(next, Math.hypot(x - place.x, y - place.y) / speed);
  }
  yield* linkFlights(map, flights, book);
}

/** Whether the stream these points lie on is a loop, and how fast it goes. */
function nextStream(map: RouteMap, points: number[]): { closed: boolean; speed: number } {
  const { stream, streams = [] } = map.tunables.world;
  const { closed, speed } = streams[map.onStreams.indexOf(points)]!;
  return { closed, speed: speed * stream.speed };
}

function* searchFrom(map: RouteMap, place: Place, book: LinkBook): Generator<void> {
  if (place.ride) {
    yield* linkRide(map, { place, state: place.ride.state }, book);
    return;
  }
  if (place.reset) {
    const { state } = place.reset;
    const choices = [...AIR_DIVE_WAITS.flatMap(airDivePlans), ...airPlans];
    yield* linkFlights(
      map,
      aimedOn(place.down, choices).map((choice) => ({ ...choice, start: state })),
      book
    );
    return;
  }
  const openSides = linkNeighbours(map, place, book);
  if (place.part >= 0) {
    yield* linkLeaving(map, place, book);
    return;
  }
  yield* linkFlights(map, flightsFrom(map, place, openSides), book);
  yield* linkBoarding(map, place, { book, openSides });
}

/** Finds the links of one place, a forecast at a time; the old ones stand until it is done. */
export function* linkPlace(map: RouteMap, index: number): Generator<void> {
  const place = map.places[index]!;
  if (!place.alive) return;
  const { terrain } = map;
  const shape = terrain.shapeVersion;
  const book = new LinkBook(index, terrain.cellSize, hasPlanets(map.tunables.world) ? 10 : 4);
  yield* searchFrom(map, place, book);
  // The terrain changed meanwhile: these links are stale already, the look-over picks them up.
  const isFresh = shape === terrain.shapeVersion && book.box !== null;
  Object.assign(place, {
    links: [...book.best].map(([to, cost]) => ({ to, cost })),
    box: book.box,
    version: isFresh ? boxShapeVersion(terrain, book.box!) : -1,
  });
  map.version += 1;
}
