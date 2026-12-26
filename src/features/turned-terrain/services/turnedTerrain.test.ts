import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { nextRandom } from "@/shared/utils/seededRandom";
import { fromBody } from "@/shared/utils/localDown";
import type { Rect } from "@/shared/types/gameGeometry.types";
import {
  clearCrater,
  createArenaState,
  EDGE_EPSILON,
  fieldDistanceAt,
} from "@/features/arena/api/arenaApi";
import { parseLevelFile } from "@/features/level-file/api/levelFileApi";
import {
  rectHits,
  topBelow,
  turnTerrain,
  type TurnedTerrain,
} from "@/features/turned-terrain/services/turnedTerrain";

/** Every point of the strip or box read one by one, half a sample apart: no shortcut. */
function readsSolid(ground: TurnedTerrain, rect: Rect): boolean {
  const { grid, pivot, down } = ground;
  const count = (length: number): number => Math.max(1, Math.ceil(length / (grid.cellSize / 2)));
  const [nx, ny] = [count(rect.w), count(rect.h)];
  for (let i = 0; i <= nx; i += 1) {
    for (let j = 0; j <= ny; j += 1) {
      const v = fromBody(down, {
        x: rect.x + EDGE_EPSILON + ((rect.w - EDGE_EPSILON * 2) * i) / nx - pivot.x,
        y: rect.y + EDGE_EPSILON + ((rect.h - EDGE_EPSILON * 2) * j) / ny - pivot.y,
      });
      if (fieldDistanceAt(grid, { x: pivot.x + v.x, y: pivot.y + v.y }) > 0) return true;
    }
  }
  return false;
}

/** The planet test level (`level-kit`) with a swinging bar over it and a crater in its top. */
function planetTerrain() {
  const text = readFileSync("public/level-kit/v2/planet-test-level.html", "utf8");
  const bar =
    '<g data-motion="spin 6s"><rect data-role="terrain" data-material="stone" x="700" y="560" width="120" height="16" /></g></svg>';
  const result = parseLevelFile(text.replace("</svg>", bar));
  if (!result.ok) throw new Error("the level does not import");
  const { terrain } = createArenaState(result.level);
  clearCrater(terrain, { x: 460, y: 370, reach: 46, shape: "round" });
  return terrain;
}

describe("turnedTerrain", () => {
  it("should find the same ground as reading every point when it skips open air", () => {
    const grid = planetTerrain();
    expect(grid.movers).toHaveLength(1);
    let seed = 11;
    const random = (from: number, to: number): number => {
      const roll = nextRandom(seed);
      seed = roll.state;
      return from + roll.value * (to - from);
    };
    const seen = { hits: 0, free: 0, tops: 0, open: 0 };
    for (let i = 0; i < 1500; i += 1) {
      const turn = random(0, Math.PI * 2);
      const at = { x: random(180, 1350), y: random(150, 920) };
      const ground = turnTerrain(grid, {
        pivot: at,
        down: { x: -Math.sin(turn), y: Math.cos(turn) },
      });
      const box = { ...at, w: random(1, 30), h: random(1, 30) };
      const hits = readsSolid(ground, box);
      expect(rectHits(ground, box)).toBe(hits);
      seen[hits ? "hits" : "free"] += 1;
      const span = { x: at.x - 14, y: at.y, w: 28, range: 240 };
      let top: number | null = null;
      for (let y = span.y; y <= span.y + span.range && top === null; y += grid.cellSize) {
        if (readsSolid(ground, { x: span.x, y, w: span.w, h: 1 })) top = y;
      }
      const found = topBelow(ground, span);
      if (top === null) expect(found).toBeNull();
      else expect(found).toBeCloseTo(top, 6);
      seen[top === null ? "open" : "tops"] += 1;
    }
    expect(Math.min(...Object.values(seen))).toBeGreaterThan(100);
  });
});
