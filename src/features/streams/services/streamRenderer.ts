import { Container, Graphics, GraphicsContext } from "pixi.js";
import { terrainSwatch } from "@/shared/config/gamePalette";
import { JUICE_WINDOWS } from "@/shared/config/gameJuice";
import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { Stream } from "@/shared/types/stream.types";

/**
 * Streams through the air (planet-decor D8): a soft ribbon in the stream's colour, drawn once, with
 * foam that runs along it at the speed it carries. The arrow in every bit of foam says which way
 * from far off. Drops fly where a blob gets in or out. Render only.
 */
export interface StreamsView {
  layer: Container;
  ribbons: StreamRibbon[];
  splashes: Graphics;
  drops: Splash[];
  /** What the blobs did when last looked at, by player id. */
  seen: Map<string, Rider>;
}

interface StreamRibbon {
  stream: Stream;
  /** Distance along the stream at each of its points. */
  marks: number[];
  length: number;
  foam: FoamDab[];
}

/** One bit of foam: its rim under the ribbon and the rest on it, moved together. */
interface FoamDab {
  under: Graphics;
  over: Graphics;
}

interface Rider {
  catches: number;
  isIn: boolean;
}

interface Splash {
  at: Vec2;
  color: number;
  bornAt: number;
}

export interface StreamsFrame {
  riders: readonly { id: string; center: Vec2; catches: number; isIn: boolean }[];
  timeSeconds: number;
  /** The flow's speed for a stream of speed 1, units / s. */
  flowSpeed: number;
  /** The OS reduced-motion setting: the foam stands still, its arrows still point the way. */
  reducedMotion: boolean;
}

/** Shares of a stream's width, and world units. */
const LOOK = {
  rim: 5,
  shine: { width: 0.4, alpha: 0.45 },
  foam: { spacing: 84, bulge: 0.15, second: { at: 0.45, bulge: 0.11 } },
  arrow: { reach: 0.13, wing: 0.2, line: 0.075 },
  splash: { drops: 7, reach: 42, size: 6 },
} as const;

const SPLASH_SECONDS = JUICE_WINDOWS.effect[1];

function strokeLine(g: Graphics, { points, closed }: Stream, style: object): void {
  g.poly([...points], closed).stroke({ join: "round", cap: "butt", ...style });
}

/** Bulges on both edges, so the ribbon's rim ripples along with the flow. */
function bulges(context: GraphicsContext, stream: Stream, look: { grow: number; color: number }) {
  const { spacing, bulge, second } = LOOK.foam;
  const half = stream.width / 2;
  const small = stream.width * second.bulge;
  const big = stream.width * bulge;
  context.circle(0, -half + big * 0.35, big + look.grow).fill(look.color);
  context.circle(spacing * second.at, half - small * 0.35, small + look.grow).fill(look.color);
}

function foamContexts(stream: Stream): { under: GraphicsContext; over: GraphicsContext } {
  const { fill, lip, seam } = terrainSwatch(stream.colorId);
  const under = new GraphicsContext();
  bulges(under, stream, { grow: LOOK.rim, color: seam });
  const over = new GraphicsContext();
  bulges(over, stream, { grow: 0, color: fill });
  const { reach, wing, line } = LOOK.arrow;
  const w = stream.width;
  // Two strokes, not one bright patch: a blob in front of it stays the brightest thing there.
  over
    .moveTo(-reach * w, -wing * w)
    .lineTo(reach * w, 0)
    .lineTo(-reach * w, wing * w)
    .stroke({ width: line * w, color: lip, cap: "round", join: "round" });
  return { under, over };
}

function createRibbon(layer: Container, stream: Stream): StreamRibbon {
  const { fill, lip, seam } = terrainSwatch(stream.colorId);
  const marks = [0];
  const ends = stream.closed ? [...stream.points, stream.points[0]!] : stream.points;
  for (let i = 1; i < ends.length; i += 1) {
    marks.push(
      marks[i - 1]! + Math.hypot(ends[i]!.x - ends[i - 1]!.x, ends[i]!.y - ends[i - 1]!.y)
    );
  }
  const length = marks[marks.length - 1]!;
  const contexts = foamContexts(stream);
  const count = Math.max(1, Math.round(length / LOOK.foam.spacing));
  const foam = Array.from({ length: count }, () => ({
    under: new Graphics(contexts.under),
    over: new Graphics(contexts.over),
  }));
  const rim = new Graphics();
  strokeLine(rim, stream, { width: stream.width + LOOK.rim * 2, color: seam });
  const body = new Graphics();
  strokeLine(body, stream, { width: stream.width, color: fill });
  const { width, alpha } = LOOK.shine;
  strokeLine(body, stream, { width: stream.width * width, color: lip, alpha });
  layer.addChild(rim, ...foam.map((dab) => dab.under), body, ...foam.map((dab) => dab.over));
  return { stream, marks, length, foam };
}

export function createStreamsView(streams: readonly Stream[] = []): StreamsView {
  const layer = new Container({ label: "streams" });
  const ribbons = streams.map((stream) => createRibbon(layer, stream));
  const splashes = new Graphics({ label: "stream splashes" });
  layer.addChild(splashes);
  return { layer, ribbons, splashes, drops: [], seen: new Map() };
}

/** Puts every bit of foam where the flow has carried it. */
function moveFoam({ stream, marks, length, foam }: StreamRibbon, flowed: number): void {
  const { points } = stream;
  const gap = length / foam.length;
  const start = flowed % gap;
  let mark = 1;
  foam.forEach((dab, i) => {
    const along = start + i * gap;
    while (mark < marks.length - 1 && marks[mark]! < along) mark += 1;
    const from = points[mark - 1]!;
    const to = points[mark % points.length]!;
    const k = (along - marks[mark - 1]!) / (marks[mark]! - marks[mark - 1]! || 1);
    const x = from.x + (to.x - from.x) * k;
    const y = from.y + (to.y - from.y) * k;
    const rotation = Math.atan2(to.y - from.y, to.x - from.x);
    for (const g of [dab.under, dab.over]) {
      g.position.set(x, y);
      g.rotation = rotation;
    }
  });
}

/** Notes who got in or out since the last frame: drops fly there. */
function noteSplashes(view: StreamsView, frame: StreamsFrame): void {
  for (const { id, center, catches, isIn } of frame.riders) {
    const seen = view.seen.get(id);
    view.seen.set(id, { catches, isIn });
    if (!seen || (seen.catches === catches && !(seen.isIn && !isIn))) continue;
    const { stream } = nearestRibbon(view.ribbons, center);
    const { lip } = terrainSwatch(stream.colorId);
    view.drops.push({ at: { ...center }, color: lip, bornAt: frame.timeSeconds });
  }
  view.drops = view.drops.filter(
    ({ bornAt }) => frame.timeSeconds >= bornAt && frame.timeSeconds - bornAt < SPLASH_SECONDS
  );
}

function nearestRibbon(ribbons: readonly StreamRibbon[], at: Vec2): StreamRibbon {
  const away = ({ stream }: StreamRibbon): number =>
    Math.min(...stream.points.map((p) => Math.hypot(p.x - at.x, p.y - at.y)));
  return ribbons.length === 1
    ? ribbons[0]!
    : ribbons.reduce((best, one) => (away(one) < away(best) ? one : best));
}

function drawSplashes(view: StreamsView, timeSeconds: number): void {
  const g = view.splashes.clear();
  const { drops, reach, size } = LOOK.splash;
  for (const { at, color, bornAt } of view.drops) {
    const k = (timeSeconds - bornAt) / SPLASH_SECONDS;
    const out = reach * (1 - (1 - k) * (1 - k));
    for (let i = 0; i < drops; i += 1) {
      const angle = (i / drops) * Math.PI * 2 + 0.4;
      const far = out * (i % 2 ? 1 : 0.7);
      g.circle(at.x + Math.cos(angle) * far, at.y + Math.sin(angle) * far, size * (1 - k));
    }
    g.fill(color);
  }
}

export function syncStreamsView(view: StreamsView, frame: StreamsFrame): void {
  if (view.ribbons.length === 0) return;
  const seconds = frame.reducedMotion ? 0 : frame.timeSeconds;
  for (const ribbon of view.ribbons) {
    moveFoam(ribbon, seconds * frame.flowSpeed * ribbon.stream.speed);
  }
  noteSplashes(view, frame);
  drawSplashes(view, frame.timeSeconds);
}
