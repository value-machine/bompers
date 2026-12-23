import type { SurvivalRecord } from "@/features/round-result/types/roundResult.types";

/** Where the best solo survival times live: whole seconds by level id (round-flow D12). */
export const SURVIVAL_BESTS_STORAGE_KEY = "bompers.survival.bests";

function readBests(): Record<string, unknown> {
  try {
    const stored: unknown = JSON.parse(
      window.localStorage.getItem(SURVIVAL_BESTS_STORAGE_KEY) ?? "{}"
    );
    return typeof stored === "object" && stored !== null ? { ...stored } : {};
  } catch {
    // Storage unavailable or not ours: no best yet.
    return {};
  }
}

/** Holds a solo survival time against the best on this level, and remembers it when it is better. */
export function recordSurvival(levelId: string, survivedSeconds: number): SurvivalRecord {
  const seconds = Math.floor(survivedSeconds);
  const bests = readBests();
  const previous = bests[levelId];
  if (typeof previous === "number" && previous >= seconds) {
    return { seconds, best: previous, isNewBest: false };
  }
  try {
    window.localStorage.setItem(
      SURVIVAL_BESTS_STORAGE_KEY,
      JSON.stringify({ ...bests, [levelId]: seconds })
    );
  } catch {
    // Storage unavailable (private mode): this time is still the best the player has seen.
  }
  return { seconds, best: seconds, isNewBest: true };
}
