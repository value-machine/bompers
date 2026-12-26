import { SWEET_RECIPE } from "@/features/level-objects/services/sweetRecipe";
import { hasCatalogEntry } from "@/features/content-catalog/api/contentCatalogApi";
import { shapeContains } from "@/shared/utils/shapeGeometry";
import type { Vec2 } from "@/shared/types/gameGeometry.types";
import { describe, expect, it } from "vitest";
import { placeObject } from "@/features/level-objects/services/objectPlacement";
import { TREE_RECIPE } from "@/features/level-objects/services/treeRecipe";

const box = { x: 100, y: 100, w: 120, h: 200 };

describe("placeObject", () => {
  it("should refuse when the kind is unknown", () => {
    expect(placeObject({ kind: "rock", box, seed: 1 })).toEqual({
      ok: false,
      reason: "unknown-kind",
    });
  });

  it("should refuse when the kind is a prototype name", () => {
    expect(placeObject({ kind: "toString", box, seed: 1 }).ok).toBe(false);
  });

  it("should keep the box and add no notes when it fits the variant", () => {
    const placed = placeObject({ kind: "tree", variant: "pine", box, seed: 1 });
    expect(placed).toMatchObject({ ok: true, variant: "pine", box, notes: [] });
  });

  it("should clamp the height and keep the bottom centre when the box is too tall", () => {
    const placed = placeObject({
      kind: "tree",
      variant: "pine",
      box: { x: 0, y: 0, w: 200, h: 1000 },
      seed: 1,
    });
    if (!placed.ok) throw new Error("expected a tree");
    expect(placed.box.h).toBe(TREE_RECIPE.height.max);
    expect(placed.box.y + placed.box.h).toBe(1000);
    expect(placed.box.x + placed.box.w / 2).toBe(100);
    expect(placed.notes[0]).toContain("height 1000");
  });

  it("should clamp the width to the variant's aspect when the box is too wide", () => {
    const placed = placeObject({
      kind: "tree",
      variant: "pine",
      box: { x: 0, y: 0, w: 400, h: 200 },
      seed: 1,
    });
    if (!placed.ok) throw new Error("expected a tree");
    expect(placed.box.w).toBe(150);
    expect(placed.box.x).toBe(125);
    expect(placed.notes[0]).toContain("width 400");
  });

  it("should use the default variant with a note when the variant is unknown", () => {
    const placed = placeObject({ kind: "tree", variant: "birch", box, seed: 1 });
    expect(placed).toMatchObject({ ok: true, variant: TREE_RECIPE.defaultVariant });
    if (placed.ok) expect(placed.notes.join()).toContain('unknown tree variant "birch"');
  });

  it("should pick the same variant per seed and more than one across seeds when none is named", () => {
    const pick = (seed: number) => {
      const placed = placeObject({ kind: "tree", box: { x: 0, y: 0, w: 160, h: 200 }, seed });
      return placed.ok ? placed.variant : "";
    };
    expect(pick(3)).toBe(pick(3));
    const picks = new Set(Array.from({ length: 40 }, (_, i) => pick(i)));
    expect(picks.size).toBeGreaterThan(2);
  });

  it("should turn every part about the rotation point when a rotation is given", () => {
    const upright = placeObject({ kind: "tree", variant: "oak", box, seed: 7 });
    const turned = placeObject({
      kind: "tree",
      variant: "oak",
      box,
      seed: 7,
      rotation: { degrees: 180, about: { x: 160, y: 300 } },
    });
    if (!upright.ok || !turned.ok) throw new Error("expected placements");
    expect(turned.rotation).toEqual({ degrees: 180, about: { x: 160, y: 300 } });
    const ys = (parts: typeof upright.parts): number[] =>
      parts.flatMap(({ shape }) => {
        if (shape.type === "circle") return [shape.cy];
        return shape.type === "polygon" ? shape.points.map((p) => p.y) : [];
      });
    // Upside down about its base: everything that stood above y 300 now hangs below it.
    expect(Math.max(...ys(upright.parts))).toBeLessThanOrEqual(300.01);
    expect(Math.min(...ys(turned.parts))).toBeGreaterThanOrEqual(299.99);
  });

  it("should leave the parts upright when the rotation is a whole turn", () => {
    const placed = placeObject({
      kind: "tree",
      box,
      seed: 3,
      rotation: { degrees: 360, about: { x: 0, y: 0 } },
    });
    expect(placed).toEqual(placeObject({ kind: "tree", box, seed: 3 }));
  });

  it("should place a ball as a square physics body with no parts when its rect is not square", () => {
    const placed = placeObject({ kind: "ball", box: { x: 100, y: 100, w: 80, h: 48 }, seed: 1 });
    expect(placed).toMatchObject({
      ok: true,
      objectClass: "physics",
      variant: "beach",
      box: { x: 116, y: 100, w: 48, h: 48 },
      parts: [],
    });
  });
});

/** Every corner or extreme of a shape. */
const reach = (shape: Parameters<typeof shapeContains>[0]): Vec2[] => {
  if (shape.type === "circle") {
    const { cx, cy, r } = shape;
    return [
      { x: cx - r, y: cy },
      { x: cx + r, y: cy },
      { x: cx, y: cy - r },
      { x: cx, y: cy + r },
    ];
  }
  if (shape.type === "polygon") return [...shape.points];
  return [
    { x: shape.x, y: shape.y },
    { x: shape.x + shape.w, y: shape.y + shape.h },
  ];
};

const placeSweet = (variant: string, h: number, degrees = 0) => {
  const { aspect } = SWEET_RECIPE.variants.find(({ id }) => id === variant)!;
  const w = h * ((aspect.min + aspect.max) / 2);
  const placed = placeObject({
    kind: "sweet",
    variant,
    box: { x: 400 - w / 2, y: 400 - h, w, h },
    seed: 3,
    rotation: { degrees, about: { x: 400, y: 600 } },
  });
  if (!placed.ok) throw new Error("not placed");
  return placed;
};

describe("SWEET_RECIPE", () => {
  for (const { id } of SWEET_RECIPE.variants) {
    it(`should fill its box with solid parts and lay every look of a ${id} on them`, () => {
      for (const h of [SWEET_RECIPE.height.min, 120, SWEET_RECIPE.height.max]) {
        const { parts, dressing, box, notes } = placeSweet(id, h);
        expect(notes).toEqual([]);
        expect(parts.length).toBeGreaterThan(0);
        for (const part of parts) {
          expect(hasCatalogEntry("material", part.materialId)).toBe(true);
          expect(hasCatalogEntry("color", part.colorId)).toBe(true);
          for (const { x, y } of reach(part.shape)) {
            expect(x).toBeGreaterThan(box.x - 5);
            expect(x).toBeLessThan(box.x + box.w + 5);
            expect(y).toBeGreaterThan(box.y - 5);
            expect(y).toBeLessThan(box.y + box.h + 5);
          }
        }
        for (const { anchors, colorId } of dressing) {
          expect(hasCatalogEntry("color", colorId)).toBe(true);
          for (const at of anchors)
            expect(parts.some(({ shape }) => shapeContains(shape, at))).toBe(true);
        }
      }
    });
  }

  it("should turn its looks along with it when it stands on a planet's side", () => {
    const upright = placeSweet("lollipop", 120);
    const under = placeSweet("lollipop", 120, 180);
    const { x, y } = upright.dressing[0]!.anchors[0]!;
    const turned = under.dressing[0]!.anchors[0]!;
    expect(turned.x).toBeCloseTo(800 - x, 1);
    expect(turned.y).toBeCloseTo(1200 - y, 1);
  });
});
