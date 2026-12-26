import { describe, expect, it } from "vitest";
import { isInJuiceWindow } from "@/shared/config/gameJuice";
import { GAME_PALETTE } from "@/shared/config/gamePalette";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import type { CombatEvent } from "@/features/combat/api/combatApi";
import {
  DRAIN_LOOK,
  createDrainView,
  syncDrainView,
  type DrainFrame,
} from "@/features/drain/services/drainRenderer";

const drain = { x: 400, y: 300, radius: 30, pull: 1, isDrain: true };

/** A blob of player 2 that went down the drain at 5 s, next to its edge. */
const gone = {
  type: "playerEliminated",
  cause: "out-of-bounds",
  timeSeconds: 5,
  victimSlot: 1,
  x: 425,
  y: 300,
} as unknown as CombatEvent;

/** The box and the colours drawn at `timeSeconds`. */
function drawn(timeSeconds: number, more: Partial<DrainFrame> = {}) {
  const view = createDrainView();
  const frame = { sources: [drain], events: [gone], timeSeconds, zoom: 1, reducedMotion: false };
  syncDrainView(view, { ...frame, ...more });
  const { bounds, instructions } = view.drains.context;
  const colors = instructions.map(
    ({ data }) => (data as { style?: { color?: number } }).style?.color
  );
  return { bounds, colors };
}

const BLUE = GAME_PALETTE.players[1]!;

describe("dark star", () => {
  it("should last inside the game-juice windows and within the time events are kept", () => {
    const { swallowSeconds, flashSeconds } = DRAIN_LOOK;
    expect(isInJuiceWindow("linger", swallowSeconds)).toBe(true);
    expect(isInJuiceWindow("effect", flashSeconds)).toBe(true);
    const kept = DEFAULT_GAME_TUNABLES.combat.eventRetentionSeconds;
    expect(swallowSeconds + flashSeconds).toBeLessThan(kept);
  });

  it("should draw the swallowed blob at the star and then flash in its colour", () => {
    expect(drawn(4).colors).not.toContain(BLUE);
    const falling = drawn(5.1);
    expect(falling.colors).toContain(BLUE);
    // Nothing is drawn outside the star's own reach.
    expect(falling.bounds.minX).toBeGreaterThan(drain.x - 100);
    expect(falling.bounds.minY).toBeGreaterThan(drain.y - 100);
    expect(falling.bounds.maxX).toBeLessThan(drain.x + 100);
    expect(drawn(5.5).colors).toContain(BLUE);
    expect(drawn(5.8).colors).not.toContain(BLUE);
  });

  it("should stand still when reduced motion is on", () => {
    const still = { events: [], reducedMotion: true };
    const { minX, maxY } = drawn(1, still).bounds;
    expect(drawn(1.7, still).bounds).toMatchObject({ minX, maxY });
  });
});
