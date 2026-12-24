import { Container, Graphics } from "pixi.js";
import { settlePopScale, type SettlePop } from "@/shared/utils/easing";
import {
  crownSeatY,
  drawCrown,
  type BlobMetrics,
  type ShapePoint,
} from "@/features/blob-look/services/blobShapes";

/**
 * The leader's crown (owner, leader-crown D1): worn on the helmet by every slot in `crowned`. A
 * crown that changes heads hops from the old one to the new one; a crown nobody gave up drops in
 * from above. Each blob owns the crown it wears (it rides the helmet's spring, the crouch and the
 * roll); this module decides when that one shows and draws the ones in the air. Render only.
 */
export interface CrownsView {
  /** Crowns in the air, over the blobs. */
  layer: Container;
  worn: Set<number>;
  /** Where each slot last wore its crown, in the players layer: a hop starts there. */
  seats: Map<number, ShapePoint>;
  flights: Map<number, CrownFlight>;
}

interface CrownFlight {
  crown: Graphics;
  from: ShapePoint;
  /** From another head (hops, turning once) or from above (drops straight). */
  hops: boolean;
  startMs: number;
}

/** What the crowns need of a blob on screen. */
export interface CrownWearer {
  slot: number;
  metrics: BlobMetrics;
  /** The crown on this blob's helmet, placed at its seat. */
  crown: Graphics;
  outlineWidth: number;
}

export interface CrownFrame {
  wearers: readonly CrownWearer[];
  crowned: ReadonlySet<number>;
  /** The players layer, whose space seats are kept in. */
  space: Container;
  nowMs: number;
  /** No hop or drop: the crown is simply there. */
  reducedMotion: boolean;
}

/** `arc` and `drop` are in blob half-widths, so they grow with the blob. */
export const CROWN_FLIGHT = { seconds: 0.45, arc: 2, drop: 5.5 };
/** The crown settles on the helmet; small enough to stay under the hearts. */
const CROWN_SETTLE: SettlePop = { seconds: 0.15, scale: 1.2 };

export const createCrownsView = (): CrownsView => ({
  layer: new Container({ label: "crowns-in-flight" }),
  worn: new Set(),
  seats: new Map(),
  flights: new Map(),
});

function endFlight(view: CrownsView, slot: number): void {
  view.flights.get(slot)?.crown.destroy();
  view.flights.delete(slot);
}

/** Starts a flight for every slot that just got a crown and is on screen. */
function startFlights(view: CrownsView, frame: CrownFrame): void {
  const { crowned, wearers, nowMs, reducedMotion } = frame;
  const givenUp = [...view.worn].filter((slot) => !crowned.has(slot));
  for (const wearer of wearers) {
    const { slot, metrics } = wearer;
    if (!crowned.has(slot) || view.worn.has(slot) || view.flights.has(slot)) continue;
    const giver = view.seats.get(givenUp.shift() ?? -1);
    const [x, y] = seatOf(wearer, frame.space);
    const crown = drawCrown(new Graphics(), metrics, wearer.outlineWidth);
    view.layer.addChild(crown);
    view.flights.set(slot, {
      crown,
      from: giver ?? [x, y - CROWN_FLIGHT.drop * metrics.r],
      hops: giver !== undefined,
      startMs: reducedMotion ? Number.NEGATIVE_INFINITY : nowMs,
    });
  }
  view.worn = new Set(crowned);
}

/** Where the blob's crown sits now, in the players layer. */
function seatOf({ crown }: CrownWearer, space: Container): ShapePoint {
  const { x, y } = space.toLocal({ x: 0, y: 0 }, crown);
  return [x, y];
}

/** Places a crown in the air; false once it has landed. */
function placeFlight(flight: CrownFlight, to: { seat: ShapePoint; r: number; nowMs: number }) {
  const t = (to.nowMs - flight.startMs) / 1000 / CROWN_FLIGHT.seconds;
  if (t >= 1) return false;
  const k = t * t * (3 - 2 * t);
  const lift = flight.hops ? CROWN_FLIGHT.arc * to.r * 4 * k * (1 - k) : 0;
  flight.crown.position.set(
    flight.from[0] + (to.seat[0] - flight.from[0]) * k,
    flight.from[1] + (to.seat[1] - flight.from[1]) * k - lift
  );
  flight.crown.rotation = flight.hops ? k * Math.PI * 2 : 0;
  return true;
}

/** Shows, hides and flies the crowns. Call after the blobs are posed for the frame. */
export function syncCrowns(view: CrownsView, frame: CrownFrame): void {
  startFlights(view, frame);
  const onScreen = new Map(frame.wearers.map((wearer) => [wearer.slot, wearer]));
  for (const slot of view.flights.keys()) {
    if (!frame.crowned.has(slot) || !onScreen.has(slot)) endFlight(view, slot);
  }
  for (const wearer of frame.wearers) {
    const { slot, crown, metrics } = wearer;
    const worn = frame.crowned.has(slot);
    crown.visible = worn;
    if (!worn) continue;
    const seat = seatOf(wearer, frame.space);
    view.seats.set(slot, seat);
    const flight = view.flights.get(slot);
    if (!flight) continue;
    const flying = placeFlight(flight, { seat, r: metrics.r, nowMs: frame.nowMs });
    crown.visible = !flying;
    flight.crown.visible = flying;
    if (flying) continue;
    const landedMs = flight.startMs + CROWN_FLIGHT.seconds * 1000;
    const scale = settlePopScale((frame.nowMs - landedMs) / 1000, CROWN_SETTLE);
    crown.scale.set(scale);
    if (scale === 1) endFlight(view, slot);
  }
}

/** The crown a blob wears, on its helmet layer (hidden until it leads). */
export function buildCrown(m: BlobMetrics): Graphics {
  const crown = new Graphics({ label: "crown", visible: false });
  crown.position.set(0, crownSeatY(m));
  return crown;
}
