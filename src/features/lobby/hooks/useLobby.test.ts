import { act } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderHookWithProviders } from "tests/test-utils";
import type { LevelLibraryEntry } from "@/features/level-file/api/levelFileApi";
import { useLobby } from "@/features/lobby/hooks/useLobby";

// The mechanism is tested on its own closed levels: the real list changes with what bots can play.
vi.mock("@/features/lobby/services/peopleOnlyLevels", () => ({
  PEOPLE_ONLY_LEVELS: new Set(["closed-a", "closed-b"]),
}));

const entry = (
  levelId: string,
  origin: LevelLibraryEntry["origin"] = "built-in"
): LevelLibraryEntry =>
  ({
    id: `${origin}:${levelId}`,
    origin,
    level: { meta: { levelId, title: levelId }, settings: { cellSize: 4, gravity: 1 } },
  }) as unknown as LevelLibraryEntry;

const LEVELS = [
  entry("closed-a"),
  entry("start-arena"),
  entry("closed-b"),
  // A player's own copy of a people-only level was never measured: it stays open.
  entry("closed-a", "imported"),
];

const joinWith = (computers: number) => {
  const { result } = renderHookWithProviders(() => useLobby(LEVELS));
  act(() => {
    result.current.dispatch({
      type: "press",
      device: { kind: "keyboard", layout: "left" },
      button: "confirm",
    });
    for (let i = 0; i < computers; i += 1) {
      result.current.dispatch({ type: "cycle", row: "computers", step: 1 });
    }
  });
  return result.current.matchSetup();
};

describe("useLobby match setup with computers", () => {
  it("should offer the round only open levels, for now and for the result screen, when a computer has joined", () => {
    const setup = joinWith(2);
    expect(setup?.levelId).toBe("built-in:start-arena");
    expect(setup?.levels.map(({ id }) => id)).toEqual([
      "built-in:start-arena",
      "imported:closed-a",
    ]);
    expect(setup?.computers).toEqual({ slots: [1, 2], skill: 0.5 });
    expect(setup?.inputSources).toEqual([{ kind: "keyboard", layout: "left" }, null, null, null]);
  });

  it("should offer every level when only people play", () => {
    const setup = joinWith(0);
    expect(setup?.levelId).toBe("built-in:closed-a");
    expect(setup?.levels).toHaveLength(4);
    expect(setup?.computers?.slots).toEqual([]);
  });
});
