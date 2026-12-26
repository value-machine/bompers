import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { GravitySource } from "@/shared/types/localDown.types";
import type { Stream } from "@/shared/types/stream.types";
import { readPathLine, type PathLine } from "@/features/streams/services/streamPath";

/** A stream element of a level file → the stream the game runs (planet-decor D8). */
export const STREAM_LIMITS = {
  width: { min: 50, max: 160, fallback: 90 },
  speed: { min: 0.3, max: 2, fallback: 1 },
  defaultColor: "frost",
} as const;

/** Distance between the points of a stream's middle, world units. */
const STRIDE = 14;
/** Ends this close together make a loop. */
const LOOP_GAP = 20;
/** A stream shorter than this carries nobody anywhere. */
const MIN_LENGTH = 120;
/** Room between a stream's edge and a drain's reach (what a drain takes in full, × its radius). */
const DRAIN_REACH = 4;

export interface StreamRequest {
  /** The element's `d`. */
  path: string;
  /** The element's `stroke-width` and `data-speed`; null = left out. */
  width: string | null;
  speed: string | null;
  colorId: string | null;
  isColor: (id: string) => boolean;
  /** Solid ground at a place. */
  isGround: (at: Vec2) => boolean;
  drains: readonly GravitySource[];
}

export interface PlacedStream {
  stream: Stream | null;
  /** What was left out or changed, for the import report. */
  notes: string[];
}

const distance = (a: Vec2, b: Vec2): number => Math.hypot(b.x - a.x, b.y - a.y);

/** The same line with its points an even stride apart. */
function evenly(points: readonly Vec2[]): Vec2[] {
  const total = points.slice(1).reduce((sum, p, i) => sum + distance(points[i]!, p), 0);
  const count = Math.max(1, Math.round(total / STRIDE));
  const even: Vec2[] = [points[0]!];
  let passed = 0;
  for (let i = 1; i < points.length; i += 1) {
    const [from, to] = [points[i - 1]!, points[i]!];
    const length = distance(from, to);
    while (even.length < count && (even.length * total) / count <= passed + length) {
      const k = length > 0 ? ((even.length * total) / count - passed) / length : 0;
      even.push({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k });
    }
    passed += length;
  }
  even.push(points[points.length - 1]!);
  return even;
}

function readSize(
  raw: string | null,
  spec: { name: string; min: number; max: number; fallback: number },
  notes: string[]
): number {
  if (raw === null) return spec.fallback;
  const value = raw.trim() === "" ? NaN : Number(raw);
  if (!Number.isFinite(value)) {
    notes.push(`${spec.name}="${raw}" is not a plain number; using ${spec.fallback}`);
    return spec.fallback;
  }
  const kept = Math.min(spec.max, Math.max(spec.min, value));
  if (kept !== value)
    notes.push(`${spec.name} ${raw} is outside ${spec.min}–${spec.max}; using ${kept}`);
  return kept;
}

function readColor({ colorId, isColor }: StreamRequest, notes: string[]): string {
  if (colorId === null || isColor(colorId)) return colorId ?? STREAM_LIMITS.defaultColor;
  notes.push(`unknown colour "${colorId}"; using ${STREAM_LIMITS.defaultColor}`);
  return STREAM_LIMITS.defaultColor;
}

/** The middle of the stream: even points, and whether it is a loop. */
function middleOf({ points, closed }: PathLine): PathLine {
  const first = points[0]!;
  const ends = distance(first, points[points.length - 1]!);
  if (!closed && (points.length < 3 || ends >= LOOP_GAP)) {
    return { points: evenly(points), closed: false };
  }
  // A loop's last point is its first again.
  return { points: evenly([...points, first]).slice(0, -1), closed: true };
}

/** Reads one stream. `stream` is null when it is unusable; `notes` then say why. */
export function placeStream(request: StreamRequest): PlacedStream {
  const line = readPathLine(request.path);
  if (typeof line === "string") return { stream: null, notes: [`${line}; ignored`] };
  const { points, closed } = middleOf(line);
  if (points.length * STRIDE < MIN_LENGTH) {
    return { stream: null, notes: [`shorter than ${MIN_LENGTH}; ignored`] };
  }
  const notes: string[] = [];
  const width = readSize(request.width, { name: "stroke-width", ...STREAM_LIMITS.width }, notes);
  const speed = readSize(request.speed, { name: "data-speed", ...STREAM_LIMITS.speed }, notes);
  const nearsDrain = request.drains.some((drain) =>
    points.some((p) => distance(p, drain) < drain.radius * DRAIN_REACH + width / 2)
  );
  if (nearsDrain) {
    return { stream: null, notes: ["runs past a drain and would carry players into it; ignored"] };
  }
  if (points.some(request.isGround)) {
    notes.push("runs through solid ground; whoever rides it is stopped there");
  }
  const colorId = readColor(request, notes);
  return { stream: { points, closed, width, speed, colorId }, notes };
}
