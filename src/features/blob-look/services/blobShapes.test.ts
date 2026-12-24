import { Container, Graphics } from "pixi.js";
import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import { outlineWidth } from "@/shared/utils/outlineWidth";
import { weaponTubeBounds, weaponTubeParts, type WeaponTubeShape } from "@/shared/utils/weaponTube";
import {
  blobMetrics,
  crownSeatY,
  drawAntennaFill,
  drawCrown,
  drawShutEye,
  helmetCentreY,
} from "@/features/blob-look/services/blobShapes";
import {
  buildCrown,
  createCrownsView,
  CROWN_FLIGHT,
  syncCrowns,
  type CrownFrame,
} from "@/features/blob-look/services/leaderCrown";
import { healthRowTop } from "@/features/combat/api/combatApi";

/** Horizontal extent of a shut eye's chevron: where its open ends and its point lie. */
const extent = (side: -1 | 1) => {
  const bounds = drawShutEye(1, side).getLocalBounds();
  return { left: bounds.minX, right: bounds.maxX };
};

describe("drawShutEye", () => {
  it("should point the left eye's chevron right, toward the nose, when squeezed shut (>)", () => {
    const { left, right } = extent(-1);
    // The open ends reach farther out (left) than the point reaches in (right).
    expect(Math.abs(left)).toBeGreaterThan(Math.abs(right));
  });

  it("should point the right eye's chevron left, toward the nose, when squeezed shut (<)", () => {
    const { left, right } = extent(1);
    expect(Math.abs(right)).toBeGreaterThan(Math.abs(left));
  });
});

describe("the leader's crown", () => {
  const { height } = DEFAULT_GAME_TUNABLES.player;
  const m = blobMetrics(height);
  const { width } = outlineWidth("character", 1);
  const crown = drawCrown(new Graphics(), m, width).getLocalBounds();
  const top = crownSeatY(m) + crown.minY;

  it("should stay under the heart row when it sits on a standing blob", () => {
    // The row's bottom edge stays put when the zoom enlarges the row; at zoom 10 it has its own size.
    const rowBottom = healthRowTop({ y: 0, height }, 10) + 6.5;
    expect(top - m.bodyLift).toBeGreaterThan(rowBottom);
  });

  it("should clear the antenna's ball when a computer leads", () => {
    const ball = drawAntennaFill(0, m).getLocalBounds();
    expect(crown.maxX).toBeLessThan(ball.minX - width);
  });

  it.each<WeaponTubeShape>(["lip", "finned", "funnel", "dish"])(
    "should let the mouth stick out when a %s barrel points up through it",
    (shape) => {
      const { right } = weaponTubeBounds(weaponTubeParts(shape, m.u).parts);
      // As long as the rocket launcher's whole lip (8 mockup units), or more.
      expect(top - (helmetCentreY(m) - right)).toBeGreaterThanOrEqual(8 * m.u);
    }
  );
});

describe("the crown changing heads", () => {
  const m = blobMetrics(DEFAULT_GAME_TUNABLES.player.height);
  const setup = () => {
    const [view, space] = [createCrownsView(), new Container()];
    const wearers = [0, 1].map((slot) => {
      const crown = space.addChild(buildCrown(m));
      crown.x = 100 + slot * 200;
      return { slot, metrics: m, crown, outlineWidth: 2 };
    });
    const draw = (nowMs: number, crowned: number[], frame: Partial<CrownFrame> = {}) =>
      syncCrowns(view, {
        wearers,
        space,
        nowMs,
        crowned: new Set(crowned),
        reducedMotion: false,
        ...frame,
      });
    const worn = () => wearers.filter(({ crown }) => crown.visible).map(({ slot }) => slot);
    return { wearers, draw, worn, air: () => view.layer.children };
  };
  const flightMs = CROWN_FLIGHT.seconds * 1000;

  it("should drop in from above when somebody takes the first lead", () => {
    const { wearers, draw, worn, air } = setup();
    draw(0, []);
    expect([worn(), air().length]).toEqual([[], 0]);
    draw(10, [0]);
    expect([worn(), air().length]).toEqual([[], 1]);
    expect(air()[0]!.x).toBeCloseTo(100);
    expect(air()[0]!.y).toBeLessThan(wearers[0]!.crown.y - 4 * m.r);
    draw(11 + flightMs, [0]);
    expect(worn()).toEqual([0]);
  });

  it("should hop from the old leader to the new one when the lead changes", () => {
    const { draw, worn, air } = setup();
    draw(0, [0]);
    draw(1000, [0]);
    draw(2000, [1]);
    expect(air()[0]!.x).toBeCloseTo(100);
    draw(2000 + flightMs / 2, [1]);
    expect(worn()).toEqual([]);
    expect(air()[0]!.x).toBeCloseTo(200);
    draw(3000, [1]);
    expect([worn(), air().length]).toEqual([[1], 0]);
  });

  it("should be there at once when the system asks for reduced motion", () => {
    const { draw, worn, air } = setup();
    draw(0, [1], { reducedMotion: true });
    expect([worn(), air().length]).toEqual([[1], 0]);
  });

  it("should sit on both when two share the lead, and go when all are equal", () => {
    const { draw, worn } = setup();
    draw(0, [0, 1]);
    draw(1000, [0, 1]);
    expect(worn()).toEqual([0, 1]);
    draw(1100, []);
    expect(worn()).toEqual([]);
  });

  it("should be worn again when the leader comes back from a knockout", () => {
    const { wearers, draw, worn, air } = setup();
    draw(0, [0]);
    draw(100, [0], { wearers: [wearers[1]!] });
    expect(air().length).toBe(0);
    draw(3100, [0]);
    expect(worn()).toEqual([0]);
  });
});
