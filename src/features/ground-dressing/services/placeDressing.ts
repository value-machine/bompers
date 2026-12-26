import type { DressingPiece, FaceMood, LevelDressing } from "@/shared/types/dressing.types";
import type { Shape2D } from "@/shared/types/gameGeometry.types";
import { seededRandom } from "@/shared/utils/seededRandom";
import {
  DRESSING_PATTERNS,
  findDressingPattern,
} from "@/features/ground-dressing/services/dressingPatterns";
import {
  rimSurface,
  topSurface,
  type DressingSurface,
  type RimArc,
} from "@/features/ground-dressing/services/dressingSurface";

interface DressingRequest {
  patternId: string;
  on: DressingSurface;
  /** Left out = the pattern's own. */
  colorId?: string;
  seed: number;
}

/** The pieces of a pattern on its ground; null when no pattern has that ID. */
function layDressing({ patternId, on, colorId, seed }: DressingRequest): DressingPiece[] | null {
  const pattern = findDressingPattern(patternId);
  if (!pattern) return null;
  return pattern.lay({ on, colorId: colorId ?? pattern.defaultColor, random: seededRandom(seed) });
}

/** The dressing that is a face instead of a pattern, and its moods; the first is the default. */
export const FACE_KIND = "face";
export const FACE_MOODS: readonly FaceMood[] = ["happy", "sleepy", "grumpy"];

/** One `dressing` element of a level file: its shape, and its attributes as written. */
export interface DressingElement {
  shape: Shape2D;
  /** `data-kind`, `data-color`, `data-arc`, `data-mood`; null = not there. */
  attr: (name: "kind" | "color" | "arc" | "mood") => string | null;
  isColor: (id: string) => boolean;
  seed: number;
}

/** What an element became, with a note for each thing that was not as asked. */
export interface PlacedDressing extends LevelDressing {
  notes: string[];
}

const NUMBER = String.raw`-?\d+(?:\.\d+)?`;
const ARC_RE = new RegExp(`^\\s*(${NUMBER})[\\s,]+(${NUMBER})\\s*$`);

/** `data-arc="from to"`: degrees clockwise from the top; null = all the way round. */
function readArc(raw: string | null, notes: string[]): RimArc | null {
  if (raw === null) return null;
  const match = ARC_RE.exec(raw);
  const arc = match && { from: Number(match[1]), to: Number(match[2]) };
  if (arc && arc.to > arc.from) return arc;
  notes.push(`data-arc="${raw}" must be two numbers, the second larger; going all the way round`);
  return null;
}

function readColor({ attr, isColor }: DressingElement, notes: string[]): string | undefined {
  const raw = attr("color")?.trim();
  if (raw === undefined || isColor(raw)) return raw;
  notes.push(`unknown color "${raw}"; using the default`);
  return undefined;
}

function placeFace(element: DressingElement): PlacedDressing | null {
  const { shape, attr } = element;
  if (shape.type !== "circle") return null;
  const notes: string[] = [];
  const colorId = readColor(element, notes);
  const raw = attr("mood")?.trim();
  const mood = FACE_MOODS.find((known) => known === raw) ?? FACE_MOODS[0]!;
  if (raw !== undefined && raw !== mood) notes.push(`unknown mood "${raw}"; using ${mood}`);
  return {
    pieces: [],
    faces: [{ x: shape.cx, y: shape.cy, radius: shape.r, mood, ...(colorId && { colorId }) }],
    notes,
  };
}

/** Builds one element's dressing; null when its kind is unknown or does not fit its shape. */
export function placeDressing(element: DressingElement): PlacedDressing | null {
  const { shape, attr, seed } = element;
  const patternId = attr("kind")?.trim() ?? "";
  if (patternId === FACE_KIND) return placeFace(element);
  if (shape.type === "polygon") return null;
  const notes: string[] = [];
  const on =
    shape.type === "circle"
      ? rimSurface({ x: shape.cx, y: shape.cy, r: shape.r }, readArc(attr("arc"), notes))
      : topSurface(shape);
  const pieces = layDressing({ patternId, on, colorId: readColor(element, notes), seed });
  return pieces && { pieces, faces: [], notes };
}

/** A pattern as level authors see it (catalog.json `dressing`, the level prompt). */
export interface ExportedDressing {
  id: string;
  label: string;
  looksLike: string;
  defaultColor: string;
}

export const exportDressingCatalog = (): ExportedDressing[] =>
  DRESSING_PATTERNS.map(({ id, label, looksLike, defaultColor }) => ({
    id,
    label,
    looksLike,
    defaultColor,
  }));
