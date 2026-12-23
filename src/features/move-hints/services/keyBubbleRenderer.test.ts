import { describe, expect, it, vi } from "vitest";
import type { PlayerState } from "@/features/player/api/playerApi";
import {
  createMoveHintsView,
  syncMoveHintsView,
  type MoveHintsFrame,
} from "@/features/move-hints/services/keyBubbleRenderer";
import { rectsOverlap } from "@/features/move-hints/services/bubbleLayout";
import type { MoveHint } from "@/features/move-hints/types/moveHints.types";

// jsdom has no canvas to measure letters with: a stand-in as wide as its letter count.
vi.mock("pixi.js", async (original) => {
  const pixi = await original<typeof import("pixi.js")>();
  class Text extends pixi.Container {
    anchor = { set: () => undefined };
    constructor(private readonly options: { text: string }) {
      super();
    }
    override get width(): number {
      return this.options.text.length * 10;
    }
  }
  return { ...pixi, Text };
});

const player = (slot: number, x: number, y = 400): PlayerState =>
  ({ id: `p${slot}`, slot, x, y, width: 28, height: 28 }) as PlayerState;
const hint = (slot: number, move: MoveHint["move"] = "run"): MoveHint => ({
  playerId: `p${slot}`,
  slot,
  move,
  keys: ["A", "D"],
  words: "run",
});

function scene() {
  const view = createMoveHintsView();
  const frame = (args: Pick<MoveHintsFrame, "hints" | "players">, dt = 1 / 60): void =>
    syncMoveHintsView(view, {
      ...args,
      world: { position: { x: 0, y: 0 }, scale: { x: 1, y: 1 } },
      viewport: { width: 1280, height: 720 },
      topInset: 110,
      dt,
    });
  const settle = (args: Pick<MoveHintsFrame, "hints" | "players">): void => {
    for (let i = 0; i < 60; i += 1) frame(args);
  };
  const boxes = () =>
    [...view.bubbles.values()].map(({ body, size }) => ({
      x: body.x - size.w / 2,
      y: body.y - size.h / 2,
      ...size,
    }));
  return { view, frame, settle, boxes };
}

describe("key bubbles", () => {
  it("should float over the blob's hearts at full size when the pop-in is over", () => {
    const { view, settle, boxes } = scene();
    settle({ hints: [hint(0)], players: [player(0, 600)] });
    const [box] = boxes();
    expect((box?.x ?? 0) + (box?.w ?? 0) / 2).toBeCloseTo(600);
    expect((box?.y ?? 0) + (box?.h ?? 0)).toBeLessThan(400 - 28);
    expect(view.bubbles.get(0)?.body.scale.x).toBe(1);
  });

  it("should end up clear of each other when four blobs stand together", () => {
    const { settle, boxes } = scene();
    const players = [0, 1, 2, 3].map((slot) => player(slot, 600 + slot * 20));
    settle({ hints: players.map(({ slot }) => hint(slot)), players });
    const placed = boxes();
    expect(placed).toHaveLength(4);
    placed.forEach((a, i) => {
      for (const b of placed.slice(i + 1)) expect(rectsOverlap(a, b)).toBe(false);
    });
  });

  it("should turn see-through when it covers someone else's blob, and back when it does not", () => {
    const { view, settle } = scene();
    const alpha = () => view.bubbles.get(0)?.body.alpha;
    settle({ hints: [hint(0)], players: [player(0, 600), player(1, 600, 350)] });
    expect(alpha()).toBeCloseTo(0.4);
    settle({ hints: [hint(0)], players: [player(0, 600), player(1, 900, 350)] });
    expect(alpha()).toBeCloseTo(1);
  });

  it("should pop out before the next move's bubble pops in when a move is done", () => {
    const { view, frame, settle } = scene();
    const players = [player(0, 600)];
    settle({ hints: [hint(0)], players });
    const first = view.bubbles.get(0);
    frame({ hints: [hint(0, "jump")], players });
    expect(view.bubbles.get(0)).toBe(first);
    settle({ hints: [hint(0, "jump")], players });
    expect(view.bubbles.get(0)).not.toBe(first);
    expect(first?.body.destroyed).toBe(true);
    expect(view.bodies.children).toHaveLength(1);
    expect(view.tails.children).toHaveLength(1);
  });

  it("should leave nothing behind when the blob is out of play", () => {
    const { view, settle } = scene();
    settle({ hints: [hint(0)], players: [player(0, 600)] });
    settle({ hints: [], players: [] });
    expect(view.bubbles.size).toBe(0);
    expect(view.bodies.children).toHaveLength(0);
    expect(view.tails.children).toHaveLength(0);
  });
});
