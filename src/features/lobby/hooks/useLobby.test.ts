import { act } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderHookWithProviders } from "tests/test-utils";
import type { LevelLibraryEntry } from "@/features/level-file/api/levelFileApi";
import { useLobby } from "@/features/lobby/hooks/useLobby";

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
  entry("tree-grove"),
  entry("start-arena"),
  entry("bomb-meadow"),
  // A player's own copy of a people-only level was never measured: it stays open.
  entry("tree-grove", "imported"),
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
      "imported:tree-grove",
    ]);
    expect(setup?.computers).toEqual({ slots: [1, 2], skill: 0.5 });
    expect(setup?.inputSources).toEqual([{ kind: "keyboard", layout: "left" }, null, null, null]);
  });

  it("should offer every level when only people play", () => {
    const setup = joinWith(0);
    expect(setup?.levelId).toBe("built-in:tree-grove");
    expect(setup?.levels).toHaveLength(4);
    expect(setup?.computers?.slots).toEqual([]);
  });
});
