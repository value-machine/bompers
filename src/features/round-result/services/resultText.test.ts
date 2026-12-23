import { describe, expect, it } from "vitest";
import { bestText, resultTitle } from "@/features/round-result/services/resultText";

const outcome = (winners: number[], count: number) => ({
  winners,
  players: Array.from({ length: count }, (_, slot) => ({
    slot,
    winsKey: `${slot}`,
    isComputer: false,
  })),
  soloSurvivalSeconds: null,
});

describe("resultText", () => {
  it("should name the single winner, list a draw, or say time when the round was played alone", () => {
    expect(resultTitle(outcome([1], 2))).toBe("P2 wins!");
    expect(resultTitle(outcome([0, 2], 3))).toBe("Draw: P1 & P3");
    expect(resultTitle(outcome([0], 1))).toBe("Time!");
    expect(resultTitle(outcome([], 0))).toBe("Time!");
  });

  it("should name a new best or show the old one when a survival round was played alone", () => {
    expect(bestText({ seconds: 48, best: 62, isNewBest: false })).toBe("Your best: 1:02");
    expect(bestText({ seconds: 62, best: 62, isNewBest: true })).toBe("New best!");
  });
});
