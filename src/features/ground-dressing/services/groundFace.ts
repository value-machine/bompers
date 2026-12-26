import type { Graphics } from "pixi.js";
import { GAME_PALETTE, terrainSwatch } from "@/shared/config/gamePalette";
import type { FaceMood, GroundFace } from "@/shared/types/dressing.types";
import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { CombatEvent } from "@/features/combat/api/combatApi";

/**
 * A face in the ground (planet-decor D2): its eyes follow the nearest blob, and it winces when
 * something blows up on its ground. A sleepy one only wakes for a blob close by. Render only.
 */

/** What the faces see and feel this frame. */
export interface FaceSight {
  /** Middles of the blobs in play. */
  blobs: readonly Vec2[];
  events: readonly CombatEvent[];
  timeSeconds: number;
  /** The OS reduced-motion setting: the eyes still follow, but nothing blinks or eases. */
  reducedMotion: boolean;
}

/** How far a face's eyes are open, 0 … 1, eased from frame to frame. */
export interface FaceLids {
  open: number;
  atSeconds: number;
}

export const createFaceLids = ({ mood }: GroundFace): FaceLids => ({
  open: mood === "sleepy" ? 0 : 1,
  atSeconds: -1,
});

export const FACE_LOOK = {
  /** Its ground reaches this many face radii out: a blast within it hurts, a blob within it wakes. */
  ground: 2.7,
  /** It winces this long (juice window `linger`). */
  winceSeconds: 0.55,
  /** Seconds to open or close about two thirds of the way (juice window `squash`). */
  lidSeconds: 0.12,
  /** A blink: every so often, this long. */
  blink: { every: 4.3, lasts: 0.13 },
} as const;

const { ink: INK } = GAME_PALETTE;

/** Seconds since the newest blast on the face's ground; Infinity without one. */
export function sinceBlast(face: GroundFace, { events, timeSeconds }: FaceSight): number {
  let since = Infinity;
  for (const event of events) {
    if (event.type !== "explosion") continue;
    const away = Math.hypot(event.x - face.x, event.y - face.y);
    if (away > face.radius * FACE_LOOK.ground) continue;
    since = Math.min(since, Math.max(0, timeSeconds - event.timeSeconds));
  }
  return since;
}

const nearestBlob = (face: GroundFace, blobs: readonly Vec2[]): { at: Vec2; away: number } | null =>
  blobs.reduce<{ at: Vec2; away: number } | null>((best, at) => {
    const away = Math.hypot(at.x - face.x, at.y - face.y);
    return !best || away < best.away ? { at, away } : best;
  }, null);

/** How far open the eyes want to be. */
function wantedOpen(face: GroundFace, away: number, t: number): number {
  const { mood } = face;
  const { every, lasts } = FACE_LOOK.blink;
  // Each face blinks at a beat of its own.
  const beat = (t + face.x * 0.013) % every;
  if (beat < lasts) return 0;
  if (mood === "sleepy") return away < face.radius * FACE_LOOK.ground ? 0.55 : 0;
  return mood === "grumpy" ? 0.72 : 1;
}

function easeLids(lids: FaceLids, wanted: number, sight: FaceSight): number {
  const dt = lids.atSeconds < 0 ? Infinity : Math.max(0, sight.timeSeconds - lids.atSeconds);
  const share = sight.reducedMotion ? 1 : 1 - Math.exp(-dt / FACE_LOOK.lidSeconds);
  lids.open += (wanted - lids.open) * share;
  lids.atSeconds = sight.timeSeconds;
  return lids.open;
}

/** A pen in the face's own measure: 1 = its radius, 0, 0 = its middle. */
interface FacePen {
  g: Graphics;
  face: GroundFace;
}

const placed = ({ face }: FacePen, x: number, y: number): [number, number] => [
  face.x + x * face.radius,
  face.y + y * face.radius,
];

/** A round-ended ink line through points of the face. */
function line({ g, face }: FacePen, points: readonly (readonly [number, number])[], width = 0.075) {
  points.forEach(([x, y], i) => {
    const at = placed({ g, face }, x, y);
    if (i === 0) g.moveTo(...at);
    else g.lineTo(...at);
  });
  g.stroke({ width: width * face.radius, color: INK, cap: "round", join: "round" });
}

/** Points of a shallow bow from one side of (x, y) to the other; `sag` > 0 hangs down. */
const bow = ({ x, y }: Vec2, half: number, sag: number): [number, number][] =>
  Array.from({ length: 9 }, (_, i) => {
    const k = (i / 8) * 2 - 1;
    return [x + k * half, y + sag * (1 - k * k)];
  });

const EYE = { x: 0.36, y: -0.12, rx: 0.2, ry: 0.25, pupil: 0.105 } as const;

function openEye(pen: FacePen, side: number, look: { open: number; toward: Vec2 }): void {
  const { g, face } = pen;
  const r = face.radius;
  const tall = Math.max(0.05, EYE.ry * look.open);
  const [x, y] = placed(pen, side * EYE.x, EYE.y + (EYE.ry - tall) * 0.4);
  g.ellipse(x, y, EYE.rx * r, tall * r)
    .fill(GAME_PALETTE.eyeWhite)
    .stroke({ width: 0.05 * r, color: INK });
  const reach = { x: EYE.rx - EYE.pupil * 0.8, y: Math.max(0, tall - EYE.pupil * 0.9) };
  const pupil = { x: x + look.toward.x * reach.x * r, y: y + look.toward.y * reach.y * r };
  const size = Math.min(EYE.pupil, tall * 0.8) * r;
  g.circle(pupil.x, pupil.y, size).fill(INK);
  g.circle(pupil.x - size * 0.32, pupil.y - size * 0.35, size * 0.3).fill(GAME_PALETTE.gloss);
}

/** Below this an eye is a closed line. */
const SHUT = 0.18;

function drawEyes(pen: FacePen, look: { open: number; toward: Vec2; hurts: boolean }): void {
  for (const side of [-1, 1]) {
    const x = side * EYE.x;
    if (look.hurts) {
      // Squeezed shut: > <
      const [out, mid] = [x + side * 0.15, x - side * 0.13];
      line(pen, [
        [out, EYE.y - 0.15],
        [mid, EYE.y],
        [out, EYE.y + 0.15],
      ]);
    } else if (look.open < SHUT) line(pen, bow({ x, y: EYE.y }, 0.18, 0.09));
    else openEye(pen, side, look);
  }
}

const MOUTH: Readonly<Record<FaceMood, { half: number; sag: number }>> = {
  happy: { half: 0.27, sag: 0.2 },
  sleepy: { half: 0.1, sag: 0.05 },
  grumpy: { half: 0.2, sag: -0.13 },
};

function drawMouth(pen: FacePen, mood: FaceMood, hurts: boolean): void {
  const { g, face } = pen;
  const y = 0.36;
  if (hurts) {
    const [cx, cy] = placed(pen, 0, y + 0.04);
    g.ellipse(cx, cy, 0.11 * face.radius, 0.14 * face.radius).fill(INK);
    return;
  }
  const { half, sag } = MOUTH[mood];
  line(pen, bow({ x: 0, y }, half, sag));
}

/** Unit vector from the face to what it watches, softer the closer it is to straight ahead. */
function lookingAt(face: GroundFace, near: { at: Vec2; away: number } | null): Vec2 {
  if (!near || near.away < 1) return { x: 0, y: 0 };
  const share = Math.min(1, near.away / (face.radius * 1.5)) / near.away;
  return { x: (near.at.x - face.x) * share, y: (near.at.y - face.y) * share };
}

/** The plate, which hides the ground's own stepped edge between two colours, and the cheeks. */
function drawSkin(pen: FacePen): void {
  const { g, face } = pen;
  if (face.colorId) {
    const { fill, lip } = terrainSwatch(face.colorId);
    g.circle(face.x, face.y, face.radius).fill(lip);
    g.circle(face.x, face.y, face.radius - 5).fill(fill);
  }
  for (const side of [-1, 1]) {
    const [x, y] = placed(pen, side * 0.6, 0.2);
    g.ellipse(x, y, 0.13 * face.radius, 0.085 * face.radius).fill({
      color: GAME_PALETTE.faceBlush,
      alpha: 0.75,
    });
  }
}

export function drawFace(
  g: Graphics,
  face: GroundFace,
  { sight, lids }: { sight: FaceSight; lids: FaceLids }
): void {
  const pen = { g, face };
  const { mood } = face;
  const near = nearestBlob(face, sight.blobs);
  const hurts = sinceBlast(face, sight) < FACE_LOOK.winceSeconds;
  const blinkClock = sight.reducedMotion
    ? FACE_LOOK.blink.every - face.x * 0.013 - 1
    : sight.timeSeconds;
  const wanted = wantedOpen(face, near?.away ?? Infinity, blinkClock);
  const open = easeLids(lids, wanted, sight);
  drawSkin(pen);
  drawEyes(pen, { open, toward: lookingAt(face, near), hurts });
  if (mood === "grumpy" && !hurts) {
    for (const side of [-1, 1])
      line(
        pen,
        [
          [side * 0.6, -0.5],
          [side * 0.18, -0.34],
        ],
        0.09
      );
  }
  drawMouth(pen, mood, hurts);
}
