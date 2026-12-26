import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import { downAt, fromBody, nearestPlanet, planetsOf, toBody } from "@/shared/utils/localDown";
import type { GravitySource } from "@/shared/types/localDown.types";

/**
 * Flames on round ground (planet-gravity D30). A fire's flames are grouped in upright blocks, and
 * a planet has no one upright: so its burning ground is cut into slices like a cake, each grouped
 * as somebody standing in the middle of that slice sees it. A slice also looks a little way into
 * its neighbours, so a flame near a cut knows the fire beside it, but draws only its own. Every
 * flame is then turned to the down at its own root.
 */

/** The slice's own upright view: every place in it has positive coordinates. */
export interface StandingView {
  toView: (world: Vec2) => Vec2;
  toWorld: (view: Vec2) => Vec2;
}

export interface FlameSlice {
  view: StandingView;
  /** The burning samples it is grouped from, the neighbours' near the cuts included. */
  samples: number[];
  /** Is this place the slice's own? */
  owns: (world: Vec2) => boolean;
}

const SLICES = 8;
const HALF_SLICE = Math.PI / SLICES;
/** How far a slice looks past its cuts: the reach of a flame's neighbours, world units. */
const LOOK_BEYOND = 36;
/** Puts the planet's middle well inside the view, so no place in reach is negative. */
const VIEW_OFFSET = 4096;
/** Blocks per row in a view: more than fit between its two ends. */
export const VIEW_STRIDE = 4096;

const wrapped = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

export const hasRoundGround = (world: GameTunables["world"]): boolean =>
  planetsOf(world).length > 0;

function viewOf({ x, y }: Vec2, down: Vec2): StandingView {
  return {
    toView: (at) => {
      const by = toBody(down, { x: at.x - x, y: at.y - y });
      return { x: by.x + VIEW_OFFSET, y: by.y + VIEW_OFFSET };
    },
    toWorld: (at) => {
      const by = fromBody(down, { x: at.x - VIEW_OFFSET, y: at.y - VIEW_OFFSET });
      return { x: x + by.x, y: y + by.y };
    },
  };
}

/** Where a place is as its nearest planet sees it: which way, and how far from the middle. */
function placeOf(planets: readonly GravitySource[], at: Vec2) {
  const planet = nearestPlanet(planets, at);
  const { x, y } = planets[planet]!;
  return { planet, angle: Math.atan2(at.y - y, at.x - x), out: Math.hypot(at.x - x, at.y - y) };
}

const sliceOf = (angle: number): number =>
  ((Math.round(angle / (2 * HALF_SLICE)) % SLICES) + SLICES) % SLICES;

/** The slices a fire burns in, with the samples (at world places `placeOfSample`) of each. */
export function flameSlices(
  world: GameTunables["world"],
  samples: readonly number[],
  placeOfSample: (sample: number) => Vec2
): FlameSlice[] {
  const planets = planetsOf(world);
  const slices = new Map<number, FlameSlice>();
  const sliceAt = (planet: number, slice: number): FlameSlice => {
    const key = planet * SLICES + slice;
    const known = slices.get(key);
    if (known) return known;
    const turn = slice * 2 * HALF_SLICE;
    const made: FlameSlice = {
      view: viewOf(planets[planet]!, { x: -Math.cos(turn), y: -Math.sin(turn) }),
      samples: [],
      owns: (at) => {
        const place = placeOf(planets, at);
        return place.planet === planet && sliceOf(place.angle) === slice;
      },
    };
    slices.set(key, made);
    return made;
  };
  for (const sample of samples) {
    const { planet, angle, out } = placeOf(planets, placeOfSample(sample));
    const own = sliceOf(angle);
    sliceAt(planet, own).samples.push(sample);
    // From here to the nearer cut, along the ground.
    const off = wrapped(angle - own * 2 * HALF_SLICE);
    if ((HALF_SLICE - Math.abs(off)) * out > LOOK_BEYOND) continue;
    sliceAt(planet, (own + (off < 0 ? -1 : 1) + SLICES) % SLICES).samples.push(sample);
  }
  return [...slices.values()];
}

/** A flame of a slice in the world: at its root's place, standing on the down there. */
export function standInWorld<Flame extends Vec2>(
  flame: Flame,
  slice: FlameSlice,
  world: GameTunables["world"]
): (Flame & { down: Vec2 }) | null {
  const at = slice.view.toWorld(flame);
  if (!slice.owns(at)) return null;
  const { x, y } = downAt(world, at);
  return { ...flame, ...at, down: { x, y } };
}
