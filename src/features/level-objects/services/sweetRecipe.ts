import type { Rect, Vec2 } from "@/shared/types/gameGeometry.types";
import { randomBetween as between } from "@/shared/utils/seededRandom";
import {
  MIN_PART_THICKNESS,
  circlePart,
  limbPart,
  looksPart,
  polygonPart,
  toBox,
  type PartLook,
} from "@/features/level-objects/services/objectParts";
import type {
  ObjectPart,
  ObjectVariant,
  TerrainObjectRecipe,
} from "@/features/level-objects/types/levelObject.types";

/**
 * The sweet recipe (planet-decor D3): things a planet of food is dressed with. What stands is
 * ordinary terrain, so it craters or burns; stripes, swirls and sprinkles are looks on top of it
 * and go with the ground under them.
 */
const STICK: PartLook = { materialId: "earth", colorId: "cream", part: "stick" };
const CANDY: PartLook = { materialId: "earth", colorId: "rose", part: "sweet" };
const WAX: PartLook = { materialId: "cardboard", colorId: "mint", part: "sweet" };
const WICK: PartLook = { materialId: "cardboard", colorId: "bark", part: "stick" };
const WAFER: PartLook = { materialId: "cardboard", colorId: "cardboard", part: "sweet" };
const CUP: PartLook = { materialId: "cardboard", colorId: "bark", part: "stick" };

type Random = () => number;
interface Size {
  w: number;
  h: number;
}

const baseOf = (box: Rect): Vec2 => ({ x: box.x + box.w / 2, y: box.y + box.h });

/** An upright bar from `y0` up to `y1` (both ≤ 0), `width` wide. */
const bar = (width: number, [y0, y1]: readonly [number, number], look: PartLook): ObjectPart =>
  limbPart({ from: { x: 0, y: y0 }, to: { x: 0, y: y1 }, w0: width, w1: width }, look);

/** Slanting stripes across an upright bar, each going with its own bit of ground. */
function stripes(
  width: number,
  [bottom, top]: readonly [number, number],
  look: { colorId: string; every: number; thick: number; slant: number }
): ObjectPart[] {
  const parts: ObjectPart[] = [];
  const half = width / 2 - 1;
  for (let y = bottom - look.every * 0.6; y - look.slant - look.thick > top + 2; y -= look.every) {
    parts.push(
      looksPart(
        [
          { x: -half, y },
          { x: half, y: y - look.slant },
          { x: half, y: y - look.slant - look.thick },
          { x: -half, y: y - look.thick },
        ],
        {
          colorId: look.colorId,
          tone: "fill",
          anchors: [{ x: 0, y: y - (look.slant + look.thick) / 2 }],
        }
      )
    );
  }
  return parts;
}

// ── Lollipop ─────────────────────────────────────────────────────────────────

/** The swirl on the candy: a spiral band in pieces, from the middle out. */
function swirl(centre: Vec2, r: number, turnAt: number): ObjectPart[] {
  const [steps, turns] = [30, 2.1];
  const on = (share: number, wide: number): Vec2 => {
    const angle = turnAt + share * turns * Math.PI * 2;
    const out = r * (0.08 + 0.78 * share) + wide * r * 0.075;
    return { x: centre.x + Math.cos(angle) * out, y: centre.y + Math.sin(angle) * out };
  };
  return Array.from({ length: steps }, (_, i) => {
    const [a, b] = [i / steps, (i + 1.08) / steps];
    return looksPart([on(a, -1), on(b, -1), on(b, 1), on(a, 1)], {
      colorId: "cream",
      tone: "lip",
      anchors: [on((a + b) / 2, 0)],
    });
  });
}

function buildLollipop({ w, h }: Size, random: Random): ObjectPart[] {
  const r = w / 2;
  const centre = { x: 0, y: -h + r };
  const stick = bar(Math.max(MIN_PART_THICKNESS, w * 0.13), [0, centre.y], STICK);
  return [stick, circlePart(centre, r, CANDY), ...swirl(centre, r, random() * Math.PI * 2)];
}

// ── Candy cane ───────────────────────────────────────────────────────────────

function buildCane({ w, h }: Size, random: Random): ObjectPart[] {
  const thick = Math.max(MIN_PART_THICKNESS * 1.5, w * 0.27);
  const bend = (w - thick) / 2;
  const side = random() < 0.5 ? -1 : 1;
  const shaft = -bend * side;
  const top = -h + bend + thick / 2;
  const look = { ...STICK, part: "sweet" as const };
  // Up the shaft, over the top and a little down the other side.
  const path: Vec2[] = [{ x: shaft, y: 0 }];
  for (let i = 0; i <= 10; i += 1) {
    const angle = Math.PI * (i / 10);
    path.push({ x: -Math.cos(angle) * bend * side, y: top - Math.sin(angle) * bend });
  }
  path.push({ x: bend * side, y: top + bend * 0.45 });
  const parts = path.slice(1).flatMap((to, i) => {
    const limb = limbPart({ from: path[i]!, to, w0: thick, w1: thick }, look);
    return i === 0 ? [limb] : [limb, circlePart(path[i]!, thick / 2, look)];
  });
  parts.push(circlePart(path[path.length - 1]!, thick / 2, look));
  return [...parts, ...caneStripes(path, thick)];
}

/** Red bands square to the cane, evenly along its whole length. */
function caneStripes(path: readonly Vec2[], thick: number): ObjectPart[] {
  const parts: ObjectPart[] = [];
  let left = thick * 0.8;
  for (let i = 0; i + 1 < path.length; i += 1) {
    const [from, to] = [path[i]!, path[i + 1]!];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const [ux, uy] = [(to.x - from.x) / length, (to.y - from.y) / length];
    for (; left < length; left += thick * 1.25) {
      const at = { x: from.x + ux * left, y: from.y + uy * left };
      const [half, long, lean] = [thick / 2 - 1, thick * 0.24, thick * 0.22];
      const corner = (across: number, along: number): Vec2 => ({
        x: at.x - uy * across * half + ux * (along * long + across * lean),
        y: at.y + ux * across * half + uy * (along * long + across * lean),
      });
      parts.push(
        looksPart([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], {
          colorId: "berry",
          tone: "fill",
          anchors: [at],
        })
      );
    }
    left -= length;
  }
  return parts;
}

// ── Candle ───────────────────────────────────────────────────────────────────

function buildCandle({ w, h }: Size): ObjectPart[] {
  const wick = Math.max(MIN_PART_THICKNESS * 1.5, h * 0.12);
  const top = -h + wick;
  return [
    bar(MIN_PART_THICKNESS, [top, -h], WICK),
    bar(w, [0, top], WAX),
    ...stripes(w, [0, top], { colorId: "cream", every: w * 0.95, thick: w * 0.36, slant: w * 0.5 }),
  ];
}

// ── Wafer ────────────────────────────────────────────────────────────────────

function buildWafer({ w, h }: Size): ObjectPart[] {
  return [
    bar(w, [0, -h], WAFER),
    ...stripes(w, [0, -h], { colorId: "bark", every: w * 0.62, thick: w * 0.17, slant: w * 0.42 }),
  ];
}

// ── Cupcake ──────────────────────────────────────────────────────────────────

function buildCupcake({ w, h }: Size, random: Random): ObjectPart[] {
  const cupTop = -h * 0.42;
  const [foot, rim] = [w * 0.3, w * 0.4];
  const cup = polygonPart(
    [
      { x: -foot, y: 0 },
      { x: foot, y: 0 },
      { x: rim, y: cupTop },
      { x: -rim, y: cupTop },
    ],
    CUP
  );
  const pleats = [-0.6, -0.2, 0.2, 0.6].map((k) =>
    looksPart(
      [
        { x: k * foot - w * 0.025, y: -2 },
        { x: k * foot + w * 0.025, y: -2 },
        { x: k * rim + w * 0.03, y: cupTop },
        { x: k * rim - w * 0.03, y: cupTop },
      ],
      { colorId: "bark", tone: "lip", anchors: [{ x: (k * (foot + rim)) / 2, y: cupTop / 2 }] }
    )
  );
  const cherry = Math.max(MIN_PART_THICKNESS / 2, h * 0.09);
  const swell = [
    { r: w * 0.5, y: cupTop },
    { r: w * 0.38, y: cupTop - h * 0.17 },
    { r: w * 0.24, y: cupTop - h * 0.32 },
  ];
  const cream = swell.flatMap(({ r, y }) => {
    const thick = h * 0.12;
    return [-1, 1]
      .map((side) => circlePart({ x: side * (r - thick), y: y - thick * 0.4 }, thick, CANDY))
      .concat(
        limbPart(
          {
            from: { x: thick - r, y: y - thick * 0.4 },
            to: { x: r - thick, y: y - thick * 0.4 },
            w0: thick * 2,
            w1: thick * 2,
          },
          CANDY
        )
      );
  });
  const sprinkles = Array.from({ length: 7 }, (_, i) => {
    const level = swell[i % 3]!;
    const at = {
      x: between(random, -0.7, 0.7) * level.r,
      y: level.y - h * between(random, 0, 0.09),
    };
    const [dx, dy] = [between(random, -4, 4), between(random, 1, 3)];
    return looksPart(
      [
        { x: at.x - dx, y: at.y - dy },
        { x: at.x - dx + 3, y: at.y - dy - 2 },
        { x: at.x + dx + 3, y: at.y + dy - 2 },
        { x: at.x + dx, y: at.y + dy },
      ],
      { colorId: (["cream", "mint", "frost"] as const)[i % 3]!, tone: "lip", anchors: [at] }
    );
  });
  const top = circlePart({ x: 0, y: -h + cherry }, cherry, { ...CANDY, colorId: "berry" });
  return [cup, ...cream, top, ...pleats, ...sprinkles];
}

const inBox =
  (build: (size: Size, random: Random) => ObjectPart[]) =>
  (box: Rect, random: Random): ObjectPart[] =>
    toBox(build({ w: box.w, h: box.h }, random), baseOf(box));

const VARIANTS: readonly ObjectVariant[] = [
  {
    id: "lollipop",
    label: "Lollipop",
    aspect: { min: 0.42, max: 0.62 },
    madeOf: "a round candy on a stick, both earth: blasts dig into them, fire only scorches them",
    build: inBox(buildLollipop),
  },
  {
    id: "candy-cane",
    label: "Candy cane",
    aspect: { min: 0.42, max: 0.6 },
    madeOf: "a striped earth hook: blasts dig into it, blobs can stand on its bend",
    build: inBox(buildCane),
  },
  {
    id: "candle",
    label: "Birthday candle",
    aspect: { min: 0.16, max: 0.26 },
    madeOf: "cardboard from wick to foot: it burns down",
    build: inBox(buildCandle),
  },
  {
    id: "wafer",
    label: "Rolled wafer",
    aspect: { min: 0.2, max: 0.34 },
    madeOf: "a cardboard roll: it breaks easily and burns away",
    build: inBox(buildWafer),
  },
  {
    id: "cupcake",
    label: "Cupcake",
    aspect: { min: 0.85, max: 1.15 },
    madeOf: "a cardboard cup that burns under earth cream and a cherry that don't",
    build: inBox(buildCupcake),
  },
];

export const SWEET_RECIPE: TerrainObjectRecipe = {
  objectClass: "terrain",
  kind: "sweet",
  label: "Sweet",
  height: { min: 48, max: 240 },
  defaultVariant: "lollipop",
  variants: VARIANTS,
};
