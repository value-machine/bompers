import { Container, Graphics } from "pixi.js";
import { GAME_PALETTE } from "@/shared/config/gamePalette";
import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { GravitySource } from "@/shared/types/localDown.types";
import { outlineWidth } from "@/shared/utils/outlineWidth";
import type { CombatEvent } from "@/features/combat/api/combatApi";

/**
 * Drains in space, the owner's "Dark star" (planet-gravity D32): a small black ball in a soft
 * glow that stardust streams into. A blob that goes down shrinks to a dot on its way in, then the
 * star flashes in that blob's colour. Render only; what a drain takes is decided by `isInDrain`.
 */
export interface DrainView {
  /** The star, and the blobs on their way in. */
  layer: Container;
  drains: Graphics;
}

export const createDrainView = (): DrainView => {
  const drains = new Graphics({ label: "drains" });
  const layer = new Container({ label: "drain layer" });
  layer.addChild(drains);
  return { layer, drains };
};

export interface DrainFrame {
  sources: readonly GravitySource[];
  events: readonly CombatEvent[];
  timeSeconds: number;
  zoom: number;
  /** The OS reduced-motion setting: the glow and the stardust stand still, the flash is halved. */
  reducedMotion: boolean;
}

/** Sizes for a hole of 30 units, the options page's; a drain of another size scales them. */
export const DRAIN_LOOK = {
  hole: 30,
  /** Soft rings of glow, from the outside in. */
  glow: { rings: 3, from: 78, step: 14, alpha: 0.16 },
  /** Grains at any time; each one runs from `from` to the hole's edge in `seconds`, turning. */
  dust: { grains: 22, from: 84, to: 30, seconds: 2.4, turn: 2.6, size: [4.2, 1.8] },
  /** A swallowed blob shrinks on its way in (juice window `linger`), … */
  swallowSeconds: 0.4,
  /** … then the star flashes in its colour and a ring runs out (juice window `effect`). */
  flashSeconds: 0.32,
  ring: { from: 34, to: 94 },
  blobRadius: 15,
} as const;

const COLORS = GAME_PALETTE.drain;

/** A blob going down this drain: where it was, its colour, and how long ago. */
interface Swallowed {
  from: Vec2;
  color: number;
  age: number;
}

/** The blobs that went down this drain just now, the newest last. */
function swallowedBy(drain: GravitySource, frame: DrainFrame): Swallowed[] {
  const lasts = DRAIN_LOOK.swallowSeconds + DRAIN_LOOK.flashSeconds;
  return frame.events.flatMap((event): Swallowed[] => {
    if (event.type !== "playerEliminated" || event.cause !== "out-of-bounds") return [];
    const age = frame.timeSeconds - event.timeSeconds;
    const from = { x: event.x - drain.x, y: event.y - drain.y };
    const isHere = Math.hypot(from.x, from.y) < drain.radius * 2;
    if (!isHere || age < 0 || age >= lasts) return [];
    const { players } = GAME_PALETTE;
    return [{ from, age, color: players[event.victimSlot % players.length]! }];
  });
}

/** What is drawn at the drain: sizes in the options page's units times `scale`, about `at`. */
interface Pen {
  g: Graphics;
  at: Vec2;
  scale: number;
}

const disc = ({ g, at, scale }: Pen, place: Vec2, r: number): Graphics =>
  g.circle(at.x + place.x * scale, at.y + place.y * scale, Math.max(0, r) * scale);

const MIDDLE: Vec2 = { x: 0, y: 0 };

function drawGlow(pen: Pen, t: number): void {
  const { rings, from, step, alpha } = DRAIN_LOOK.glow;
  for (let i = 0; i < rings; i += 1) {
    const r = from - i * step + Math.sin(t * 2 + i) * 2;
    disc(pen, MIDDLE, r).fill({ color: COLORS.rim, alpha });
  }
}

/** Grains of stardust on their way in, turning round the star as they go. */
function drawDust(pen: Pen, t: number): void {
  const { grains, from, to, seconds, turn, size } = DRAIN_LOOK.dust;
  for (let i = 0; i < grains; i += 1) {
    const k = (t / seconds + i * 0.37) % 1;
    const out = from - (from - to) * k * k;
    const angle = i * 2.4 + k * turn;
    const place = { x: Math.cos(angle) * out, y: Math.sin(angle) * out };
    const color = COLORS.dust[i % COLORS.dust.length]!;
    disc(pen, place, size[0] - (size[0] - size[1]) * k).fill({ color, alpha: Math.min(1, k * 4) });
  }
}

/** The black ball; `flash` runs 1 → 0 after it swallowed a blob of colour `color`. */
function drawStar(
  pen: Pen,
  look: { t: number; flash: number; color: number; strength: number }
): void {
  const { t, flash, color, strength } = look;
  const r = DRAIN_LOOK.hole + Math.sin(t * 3) * 1.2 - flash * 7;
  disc(pen, MIDDLE, r + 4).fill(flash > 0 ? color : COLORS.rim);
  disc(pen, MIDDLE, r).fill(COLORS.hole);
  disc(pen, { x: -9, y: -10 }, 6).fill({ color: GAME_PALETTE.gloss, alpha: 0.35 });
  if (flash <= 0) return;
  const { from, to } = DRAIN_LOOK.ring;
  disc(pen, MIDDLE, from + (to - from) * (1 - flash)).stroke({
    width: (7 * flash + 1) * pen.scale,
    color,
    alpha: flash * strength,
  });
}

/** A place `k` of the way (0 → 1) from `from` to the middle, on a curve round it. */
function turnedIn(from: Vec2, k: number): Vec2 {
  const turn = Math.atan2(from.y, from.x) + k * 2;
  const out = Math.hypot(from.x, from.y) * (1 - k);
  return { x: Math.cos(turn) * out, y: Math.sin(turn) * out };
}

/** Corners of a drawn curve. */
const CORNERS = 24;

/** An arc of the blob's outline, `from` to `to` radians round (0, y), as a flat x, y list. */
function arcPoints(r: number, { y, from, to }: { y: number; from: number; to: number }): number[] {
  return Array.from({ length: CORNERS + 1 }, (_, i) => {
    const angle = from + ((to - from) * i) / CORNERS;
    return [Math.cos(angle) * r, y + Math.sin(angle) * r];
  }).flat();
}

const BODY = arcPoints(DRAIN_LOOK.blobRadius, { y: 0, from: 0, to: Math.PI * 2 });
const HELMET = arcPoints(DRAIN_LOOK.blobRadius - 1, { y: -4, from: Math.PI, to: Math.PI * 2 });

/** The blob on its way in: it turns, stretches and shrinks to a dot. */
function drawSwallowed(pen: Pen, { from, color, age }: Swallowed, ink: number): void {
  const k = age / DRAIN_LOOK.swallowSeconds;
  if (k >= 1) return;
  const place = turnedIn(from, k);
  const size = 1 - k * 0.85;
  const [wide, tall] = [size * (1 + k * 0.6), size / (1 + k * 0.6)];
  const [cos, sin] = [Math.cos(k * 2.6), Math.sin(k * 2.6)];
  // By hand: Pixi's own transform does not turn arcs along with the rest.
  const placed = (points: readonly number[]): number[] =>
    points.map((_, i) => {
      const x = points[i - (i % 2)]! * wide;
      const y = points[i - (i % 2) + 1]! * tall;
      return i % 2
        ? pen.at.y + place.y + x * sin + y * cos
        : pen.at.x + place.x + x * cos - y * sin;
    });
  const outline = { width: ink * size, color: GAME_PALETTE.ink };
  pen.g.poly(placed(BODY)).fill(color).stroke(outline);
  pen.g.poly(placed(HELMET)).fill(GAME_PALETTE.helmet).stroke(outline);
}

/** One drain with all that is going on at it. */
function drawDrain(g: Graphics, drain: GravitySource, frame: DrainFrame): void {
  const pen = { g, at: drain, scale: drain.radius / DRAIN_LOOK.hole };
  const t = frame.reducedMotion ? 0 : frame.timeSeconds;
  const swallowed = swallowedBy(drain, frame);
  const last = swallowed.filter(({ age }) => age >= DRAIN_LOOK.swallowSeconds).pop();
  const flash = last ? 1 - (last.age - DRAIN_LOOK.swallowSeconds) / DRAIN_LOOK.flashSeconds : 0;
  drawGlow(pen, t);
  drawDust(pen, t);
  const strength = frame.reducedMotion ? 0.5 : 1;
  drawStar(pen, { t, flash, color: last?.color ?? COLORS.rim, strength });
  const { width } = outlineWidth("prop", frame.zoom);
  for (const blob of swallowed) drawSwallowed(pen, blob, width);
}

export function syncDrainView(view: DrainView, frame: DrainFrame): void {
  const g = view.drains.clear();
  for (const drain of frame.sources) if (drain.isDrain) drawDrain(g, drain, frame);
}
