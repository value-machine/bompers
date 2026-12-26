import type { DressingPiece, SwatchTone } from "@/shared/types/dressing.types";
import type { Vec2 } from "@/shared/types/gameGeometry.types";
import { randomBetween as between } from "@/shared/utils/seededRandom";
import type { DressingSurface } from "@/features/ground-dressing/services/dressingSurface";

/**
 * The patterns a level can lay on its ground. Each is many small pieces, so a crater takes only
 * the ones it dug the ground away from. Pure for a given `random`.
 */
interface Laying {
  on: DressingSurface;
  /** The colour the author asked for, or the pattern's own. */
  colorId: string;
  random: () => number;
}

export interface DressingPattern {
  id: string;
  label: string;
  /** One line for level authors. */
  looksLike: string;
  defaultColor: string;
  lay: (laying: Laying) => DressingPiece[];
}

interface Look {
  colorId: string;
  tone: SwatchTone;
  anchors: readonly Vec2[];
}

const polygon = (points: readonly Vec2[], look: Look): DressingPiece => ({
  shape: { type: "polygon", points },
  ...look,
});

const disc = (at: Vec2, r: number, look: Look): DressingPiece => ({
  shape: { type: "circle", cx: at.x, cy: at.y, r },
  ...look,
});

/** Points along a stretch of the ground, `depthAt` deep at each share (0 … 1) of it. */
function edge(
  on: DressingSurface,
  stretch: { from: number; to: number; steps: number },
  depthAt: (share: number) => number
): Vec2[] {
  const { from, to, steps } = stretch;
  return Array.from({ length: steps + 1 }, (_, i) =>
    on.at(from + ((to - from) * i) / steps, depthAt(i / steps))
  );
}

// ── Icing ────────────────────────────────────────────────────────────────────

const ICING = {
  /** Width of one drip, and how deep the glaze is between and at the drips. */
  drip: 38,
  band: 13,
  depth: [24, 50],
  /** Half a drip's width. */
  tongue: 10.5,
  /** The light edge along the surface. */
  shine: 5,
  steps: 22,
} as const;

/** How deep the glaze is `aside` of a drip's middle: straight sides, a round end, a soft notch. */
function dripDepth(aside: number, deepest: number): number {
  const { band, tongue } = ICING;
  if (aside < tongue) return deepest - tongue + Math.sqrt(tongue * tongue - aside * aside);
  return band + Math.max(0, deepest - tongue - band) * Math.exp(-(aside - tongue) / 1.6);
}

/** A glaze with round drips: a band along the ground, each drip its own piece. */
function layIcing({ on, colorId, random }: Laying): DressingPiece[] {
  const count = Math.max(1, Math.round(on.length / ICING.drip));
  const width = on.length / count;
  return Array.from({ length: count }, (_, i) => {
    const from = i * width;
    const deepest = Math.min(on.depth, between(random, ICING.depth[0], ICING.depth[1]));
    // Half a unit over its neighbours: no hairline of ground between two drips.
    const stretch = { from: from - 0.5, to: from + width + 0.5, steps: ICING.steps };
    const under = edge(on, stretch, (share) => dripDepth(Math.abs(share - 0.5) * width, deepest));
    const middle = from + width / 2;
    const anchors = [on.at(middle, 5), on.at(middle, deepest * 0.6)];
    const glint = on.at(middle - width * 0.16, deepest * 0.62);
    return [
      polygon([...edge(on, stretch, () => -1), ...under.reverse()], {
        colorId,
        tone: "fill",
        anchors,
      }),
      polygon([...edge(on, stretch, () => -1), ...edge(on, stretch, () => ICING.shine).reverse()], {
        colorId,
        tone: "lip",
        anchors,
      }),
      disc(glint, 2.6, { colorId, tone: "lip", anchors }),
    ];
  }).flat();
}

// ── Scattered pieces ─────────────────────────────────────────────────────────

/** Places in rows under the ground, each row half a step on from the last, a little shaken. */
function rows(
  { on, random }: Laying,
  look: { first: number; row: number; step: number; last: number; shake: number }
): { at: Vec2; along: number; deep: number }[] {
  const places: { at: Vec2; along: number; deep: number }[] = [];
  for (let k = 0; look.first + k * look.row <= look.last; k += 1) {
    const deep = look.first + k * look.row;
    // On round ground a deeper row is shorter: fewer pieces, the same distance apart.
    const shrink = Math.hypot(
      on.at(1, deep).x - on.at(0, deep).x,
      on.at(1, deep).y - on.at(0, deep).y
    );
    const count = Math.floor((on.length * shrink) / look.step);
    for (let i = 0; i < count; i += 1) {
      const share = (i + (k % 2 ? 0.75 : 0.25) + between(random, -look.shake, look.shake)) / count;
      const along = share * on.length;
      const at = on.at(along, deep + between(random, -look.shake, look.shake) * look.row);
      places.push({ at, along, deep });
    }
  }
  return places;
}

/** A small capsule at `at`, turned by `angle`. */
function rod(at: Vec2, size: { long: number; thick: number }, angle: number): Vec2[] {
  const [half, r] = [size.long / 2 - size.thick / 2, size.thick / 2];
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return Array.from({ length: 12 }, (_, i) => {
    const turn = -Math.PI / 2 + (Math.PI * (i % 6)) / 5 + (i < 6 ? 0 : Math.PI);
    const x = (i < 6 ? half : -half) + Math.cos(turn) * r;
    const y = Math.sin(turn) * r;
    return { x: at.x + x * cos - y * sin, y: at.y + x * sin + y * cos };
  });
}

/** Colours that show on any swatch, taken in turn; the author's colour is left out of them. */
const SPRINKLE_COLORS = ["cream", "mint", "frost", "cardboard"] as const;

function laySprinkles(laying: Laying): DressingPiece[] {
  const colors = SPRINKLE_COLORS.filter((id) => id !== laying.colorId);
  return rows(laying, { first: 9, row: 13, step: 24, last: 24, shake: 0.24 }).map(({ at }, i) =>
    polygon(rod(at, { long: 11, thick: 4.4 }, laying.random() * Math.PI), {
      colorId: colors[i % colors.length]!,
      tone: "lip",
      anchors: [at],
    })
  );
}

/** Lumps of chocolate all over, down to half way in. */
function layChips(laying: Laying): DressingPiece[] {
  const { on, colorId, random } = laying;
  const last = Math.min(on.depth * 0.48, 140);
  return rows(laying, { first: 17, row: 30, step: 46, last, shake: 0.22 }).flatMap(({ at }) => {
    const r = between(random, 6.5, 10.5);
    const start = random() * Math.PI * 2;
    const lump = Array.from({ length: 7 }, (_, i) => {
      const angle = start + (i * 2 * Math.PI) / 7;
      const out = r * between(random, 0.86, 1.12);
      return { x: at.x + Math.cos(angle) * out, y: at.y + Math.sin(angle) * out };
    });
    const anchors = [at];
    const glint = { x: at.x - r * 0.3, y: at.y - r * 0.35 };
    return [
      polygon(lump, { colorId, tone: "fill", anchors }),
      disc(glint, r * 0.24, { colorId, tone: "lip", anchors }),
    ];
  });
}

/** Little drops pointing outward, like a strawberry's. */
function laySeeds(laying: Laying): DressingPiece[] {
  const { on, colorId } = laying;
  const last = Math.min(on.depth * 0.5, 120);
  const drop: readonly (readonly [number, number])[] = [
    [0, -5.5],
    [2.2, -1.5],
    [2.6, 1.6],
    [1.4, 3.8],
    [-1.4, 3.8],
    [-2.6, 1.6],
    [-2.2, -1.5],
  ];
  return rows(laying, { first: 15, row: 20, step: 33, last, shake: 0.06 }).map(
    ({ at, along, deep }) =>
      polygon(
        drop.map(([x, y]) => on.at(along + x, deep + y)),
        { colorId, tone: "lip", anchors: [at] }
      )
  );
}

/** Pointed leaves standing up from the ground, like the crown of a berry. */
function layLeaves({ on, colorId, random }: Laying): DressingPiece[] {
  const count = Math.max(1, Math.round(on.length / 21));
  const width = on.length / count;
  return Array.from({ length: count }, (_, i) => {
    const root = (i + 0.5) * width;
    const tall = between(random, 20, 34);
    const lean = between(random, -0.5, 0.5) * width;
    const half = width * 0.72;
    const anchors = [on.at(root, 6)];
    const leaf = [
      on.at(root - half, 9),
      on.at(root - half * 0.8, -tall * 0.35),
      on.at(root + lean, -tall),
      on.at(root + half * 0.8, -tall * 0.35),
      on.at(root + half, 9),
    ];
    const rib = [
      on.at(root - 1.5, 4),
      on.at(root + lean * 0.8, -tall * 0.72),
      on.at(root + 1.5, 4),
    ];
    return [
      polygon(leaf, { colorId, tone: i % 2 ? "fill" : "seam", anchors }),
      polygon(rib, { colorId, tone: "lip", anchors }),
    ];
  }).flat();
}

const PATTERNS: readonly DressingPattern[] = [
  {
    id: "icing",
    label: "Icing",
    looksLike: "a glaze with round drips along the ground",
    defaultColor: "rose",
    lay: layIcing,
  },
  {
    id: "sprinkles",
    label: "Sprinkles",
    looksLike: "coloured sugar rods just under the surface; lay them after icing",
    defaultColor: "rose",
    lay: laySprinkles,
  },
  {
    id: "chips",
    label: "Chocolate chips",
    looksLike: "dark lumps spread half way into the ground",
    defaultColor: "bark",
    lay: layChips,
  },
  {
    id: "seeds",
    label: "Seeds",
    looksLike: "rows of small pale drops, like on a strawberry",
    defaultColor: "cream",
    lay: laySeeds,
  },
  {
    id: "leaves",
    label: "Leaves",
    looksLike: "a crown of pointed leaves standing 20 to 34 above the ground",
    defaultColor: "moss",
    lay: layLeaves,
  },
];

export const DRESSING_PATTERNS = PATTERNS;

/** The pattern with this ID, or null. */
export const findDressingPattern = (id: string): DressingPattern | null =>
  PATTERNS.find((pattern) => pattern.id === id) ?? null;
