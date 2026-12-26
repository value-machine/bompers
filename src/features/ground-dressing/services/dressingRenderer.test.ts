import { describe, expect, it } from "vitest";
import { isInJuiceWindow } from "@/shared/config/gameJuice";
import type { LevelDressing } from "@/shared/types/dressing.types";
import type { Vec2 } from "@/shared/types/gameGeometry.types";
import { buildTerrainFromLevel, clearCrater } from "@/features/arena/api/arenaApi";
import type { CombatEvent } from "@/features/combat/api/combatApi";
import { hasCatalogEntry } from "@/features/content-catalog/api/contentCatalogApi";
import {
  createDressingView,
  syncDressingView,
} from "@/features/ground-dressing/services/dressingRenderer";
import { DRESSING_PATTERNS } from "@/features/ground-dressing/services/dressingPatterns";
import { FACE_LOOK, sinceBlast } from "@/features/ground-dressing/services/groundFace";
import { placeDressing } from "@/features/ground-dressing/services/placeDressing";

const planet = { type: "circle", cx: 400, cy: 400, r: 150 } as const;

const lay = (kind: string, attrs: Partial<Record<"color" | "arc" | "mood", string>> = {}) =>
  placeDressing({
    shape: planet,
    attr: (name) => (name === "kind" ? kind : (attrs[name as "color"] ?? null)),
    isColor: (id) => hasCatalogEntry("color", id),
    seed: 7,
  });

const outOf = ({ x, y }: Vec2): number => Math.hypot(x - planet.cx, y - planet.cy);

const terrain = () =>
  buildTerrainFromLevel({
    formatVersion: 1,
    meta: { levelId: "dressed", title: "Dressed" },
    settings: { cellSize: 4, gravity: 1 },
    worldSize: { w: 800, h: 800 },
    terrain: [{ shape: planet, materialId: "earth" }],
    spawns: [{ x: 400, y: 230 }],
    drops: [],
    collectibles: [],
    bounds: { x: 0, y: 0, w: 800, h: 800 },
  });

const frame = (dressing: LevelDressing, grid: ReturnType<typeof terrain>) => ({
  dressing,
  terrain: grid,
  blobs: [{ x: 400, y: 236 }],
  events: [] as CombatEvent[],
  timeSeconds: 1,
  reducedMotion: false,
});

describe("dressing patterns", () => {
  for (const { id } of DRESSING_PATTERNS) {
    it(`should lay ${id} all round a planet on solid ground, the same for the same seed`, () => {
      const laid = lay(id)!;
      expect(laid.notes).toEqual([]);
      expect(laid.pieces).toEqual(lay(id)!.pieces);
      const sides = new Set<string>();
      for (const { anchors, colorId } of laid.pieces) {
        expect(hasCatalogEntry("color", colorId)).toBe(true);
        for (const at of anchors) expect(outOf(at)).toBeLessThan(planet.r);
        const { x, y } = anchors[0]!;
        sides.add(`${x > planet.cx}:${y > planet.cy}`);
      }
      expect(sides.size).toBe(4);
    });
  }

  it("should keep to its arc and say what it could not use", () => {
    const crown = lay("leaves", { arc: "-40 40" })!;
    expect(crown.pieces.every(({ anchors }) => anchors[0]!.y < planet.cy - 90)).toBe(true);
    const odd = lay("icing", { arc: "40 -40", color: "neon" })!;
    expect(odd.notes).toHaveLength(2);
    expect(lay("glitter")).toBeNull();
    expect(lay("face", { mood: "sleepy" })!.faces).toEqual([
      { x: 400, y: 400, radius: 150, mood: "sleepy" },
    ]);
  });
});

describe("dressing on the ground", () => {
  it("should lose only the pieces a crater dug the ground away from", () => {
    const grid = terrain();
    const dressing = lay("sprinkles")!;
    const view = createDressingView(dressing);
    const left = () => view.patches.flatMap(({ pieces }) => pieces);
    syncDressingView(view, frame(dressing, grid));
    expect(left()).toHaveLength(dressing.pieces.length);
    const at = { x: 400, y: 250 };
    clearCrater(grid, { ...at, reach: 50, shape: "round" });
    syncDressingView(view, frame(dressing, grid));
    expect(left().length).toBeLessThan(dressing.pieces.length);
    const kept = new Set(left());
    for (const piece of dressing.pieces) {
      const { x, y } = piece.anchors[0]!;
      const away = Math.hypot(x - at.x, y - at.y);
      if (away < 40) expect(kept.has(piece)).toBe(false);
      if (away > 60) expect(kept.has(piece)).toBe(true);
    }
  });

  it("should feel a blast on its own ground only, for a moment inside the juice window", () => {
    const face = lay("face")!.faces[0]!;
    const small = { ...face, radius: 60 };
    const blast = (x: number) =>
      ({ type: "explosion", x, y: 400, timeSeconds: 0.8 }) as unknown as CombatEvent;
    const sight = { ...frame({ pieces: [], faces: [small] }, terrain()) };
    expect(sinceBlast(small, { ...sight, events: [blast(520)] })).toBeCloseTo(0.2);
    expect(sinceBlast(small, { ...sight, events: [blast(700)] })).toBe(Infinity);
    expect(isInJuiceWindow("linger", FACE_LOOK.winceSeconds)).toBe(true);
    expect(isInJuiceWindow("squash", FACE_LOOK.lidSeconds)).toBe(true);
  });
});
