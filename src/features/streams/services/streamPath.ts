import type { Vec2 } from "@/shared/types/gameGeometry.types";

/**
 * Turns the `d` of an SVG path into points on its curve: one line, any of `M L H V C S Q T A Z`,
 * capital or small. Pure (no DOM: the sim, the tests and the browser get the same points). Written
 * by hand on purpose: a path package would be a new dependency for these few curves.
 */
export interface PathLine {
  points: Vec2[];
  closed: boolean;
}

const COMMAND_RE = /([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi;
const NUMBER_RE = /[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi;
const NUMBERS: Readonly<Record<string, number>> = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  C: 6,
  S: 4,
  Q: 4,
  T: 2,
  A: 7,
  Z: 0,
};
/** Points on every curve, before they are spread evenly. */
const CURVE_POINTS = 48;

interface Pen {
  at: Vec2;
  /** The last curve's handle, mirrored by `S` and `T`. */
  handle: Vec2 | null;
  points: Vec2[];
  closed: boolean;
}

/** Points of a curve through `corners` (3 = quadratic, 4 = cubic), without its first. */
function bend(corners: readonly Vec2[]): Vec2[] {
  return Array.from({ length: CURVE_POINTS }, (_, i) => {
    const t = (i + 1) / CURVE_POINTS;
    let row = [...corners];
    while (row.length > 1) {
      row = row.slice(1).map((next, k) => ({
        x: row[k]!.x + (next.x - row[k]!.x) * t,
        y: row[k]!.y + (next.y - row[k]!.y) * t,
      }));
    }
    return row[0]!;
  });
}

const angleOf = (v: Vec2): number => Math.atan2(v.y, v.x);

/** Points of an SVG arc (the spec's endpoint form turned into its centre form). */
function arc(from: Vec2, to: Vec2, values: readonly number[]): Vec2[] {
  const [rawX = 0, rawY = 0, turn = 0, large = 0, sweep = 0] = values;
  let [rx, ry] = [Math.abs(rawX), Math.abs(rawY)];
  if (rx < 1e-6 || ry < 1e-6) return [to];
  const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  const half = { x: (from.x - to.x) / 2, y: (from.y - to.y) / 2 };
  const own = { x: cos * half.x + sin * half.y, y: -sin * half.x + cos * half.y };
  const reach = Math.hypot(own.x / rx, own.y / ry);
  if (reach < 1e-9) return [];
  if (reach > 1) [rx, ry] = [rx * reach, ry * reach];
  const flat = (own.x / rx) ** 2 + (own.y / ry) ** 2;
  const side = (large !== 0) === (sweep !== 0) ? -1 : 1;
  const out = side * Math.sqrt(Math.max(0, 1 / flat - 1));
  const middle = { x: (out * rx * own.y) / ry, y: (-out * ry * own.x) / rx };
  const start = angleOf({ x: (own.x - middle.x) / rx, y: (own.y - middle.y) / ry });
  let span = angleOf({ x: (-own.x - middle.x) / rx, y: (-own.y - middle.y) / ry }) - start;
  if (sweep !== 0 && span < 0) span += Math.PI * 2;
  if (sweep === 0 && span > 0) span -= Math.PI * 2;
  const center = {
    x: cos * middle.x - sin * middle.y + (from.x + to.x) / 2,
    y: sin * middle.x + cos * middle.y + (from.y + to.y) / 2,
  };
  return Array.from({ length: CURVE_POINTS }, (_, i) => {
    const angle = start + (span * (i + 1)) / CURVE_POINTS;
    const p = { x: Math.cos(angle) * rx, y: Math.sin(angle) * ry };
    return { x: center.x + cos * p.x - sin * p.y, y: center.y + sin * p.x + cos * p.y };
  });
}

const mirrored = ({ at, handle }: Pen): Vec2 =>
  handle ? { x: 2 * at.x - handle.x, y: 2 * at.y - handle.y } : at;

/** One command with its numbers, already counted. */
function draw(pen: Pen, letter: string, values: readonly number[]): void {
  const kind = letter.toUpperCase();
  const origin = letter === kind ? { x: 0, y: 0 } : pen.at;
  const place = (i: number): Vec2 => ({ x: origin.x + values[i]!, y: origin.y + values[i + 1]! });
  const goTo = (to: Vec2, points: Vec2[], handle: Vec2 | null = null): void => {
    pen.points.push(...points);
    pen.at = to;
    pen.handle = handle;
  };
  const straight = (to: Vec2): void => goTo(to, [to]);
  const curve = (...corners: Vec2[]): void =>
    goTo(corners[corners.length - 1]!, bend([pen.at, ...corners]), corners[corners.length - 2]!);
  const draws: Record<string, () => void> = {
    M: () => straight(place(0)),
    L: () => straight(place(0)),
    H: () => straight({ x: origin.x + values[0]!, y: pen.at.y }),
    V: () => straight({ x: pen.at.x, y: origin.y + values[0]! }),
    C: () => curve(place(0), place(2), place(4)),
    S: () => curve(mirrored(pen), place(0), place(2)),
    Q: () => curve(place(0), place(2)),
    T: () => curve(mirrored(pen), place(0)),
    A: () => goTo(place(5), arc(pen.at, place(5), values)),
  };
  draws[kind]!();
}

/** The points of a path, or what is wrong with it. */
export function readPathLine(d: string): PathLine | string {
  const pen: Pen = { at: { x: 0, y: 0 }, handle: null, points: [], closed: false };
  const commands = [...d.matchAll(COMMAND_RE)];
  if (commands[0]?.[1]?.toUpperCase() !== "M" || d.trim().search(/m/i) !== 0)
    return "its d must start with M";
  for (const [index, [, letter = "", rest = ""]] of commands.entries()) {
    const kind = letter.toUpperCase();
    if (pen.closed || (kind === "M" && index > 0)) return "its d must be one line, not several";
    if (kind === "Z") {
      pen.closed = true;
      continue;
    }
    const values = (rest.match(NUMBER_RE) ?? []).map(Number);
    const each = NUMBERS[kind]!;
    if (values.length === 0 || values.length % each !== 0)
      return `its d has the wrong count of numbers after ${letter}`;
    for (let i = 0; i < values.length; i += each) draw(pen, letter, values.slice(i, i + each));
  }
  return { points: pen.points, closed: pen.closed };
}
