import { afterEach, describe, expect, it, vi } from "vitest";
import {
  recordSurvival,
  SURVIVAL_BESTS_STORAGE_KEY,
} from "@/features/round-result/services/survivalBests";

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe("recordSurvival", () => {
  it("should keep the best whole seconds per level when times come in", () => {
    expect(recordSurvival("a", 48.9)).toEqual({ seconds: 48, best: 48, isNewBest: true });
    expect(recordSurvival("a", 48.2)).toEqual({ seconds: 48, best: 48, isNewBest: false });
    expect(recordSurvival("a", 20)).toEqual({ seconds: 20, best: 48, isNewBest: false });
    expect(recordSurvival("b", 10)).toEqual({ seconds: 10, best: 10, isNewBest: true });
    expect(recordSurvival("a", 62)).toEqual({ seconds: 62, best: 62, isNewBest: true });
  });

  it("should start over when the stored value is not ours", () => {
    window.localStorage.setItem(SURVIVAL_BESTS_STORAGE_KEY, "nope");
    expect(recordSurvival("a", 5).isNewBest).toBe(true);
  });

  it("should still show the time when storage is unavailable", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(recordSurvival("a", 5)).toEqual({ seconds: 5, best: 5, isNewBest: true });
  });
});
