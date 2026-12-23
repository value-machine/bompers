import { describe, expect, it } from "vitest";
import { countWin, createWinTally, winsOf } from "@/features/round-result/services/winTally";
import type { RoundOutcome } from "@/features/round-result/types/roundResult.types";

const round = (winners: number[], ...deviceKeys: string[]): RoundOutcome => ({
  winners,
  players: deviceKeys.map((deviceKey, slot) => ({ slot, deviceKey })),
  soloSurvivalSeconds: null,
});

describe("winTally", () => {
  it("should give the only winner a win when two or more played", () => {
    const tally = createWinTally();
    countWin(tally, round([1], "keys", "pad"));
    countWin(tally, round([1], "keys", "pad"));
    expect(winsOf(tally, round([1], "keys", "pad"))).toEqual([
      { slot: 0, wins: 0 },
      { slot: 1, wins: 2 },
    ]);
  });

  it("should give nobody a win when the round is a draw or played alone", () => {
    const tally = createWinTally();
    countWin(tally, round([0, 1], "keys", "pad"));
    countWin(tally, round([0], "keys"));
    expect([...tally.values()]).toEqual([]);
    expect(winsOf(tally, round([0], "keys"))).toEqual([]);
  });

  it("should keep a player's wins when it comes back in another slot", () => {
    const tally = createWinTally();
    countWin(tally, round([0], "pad", "keys"));
    expect(winsOf(tally, round([], "keys", "pad"))).toEqual([
      { slot: 0, wins: 0 },
      { slot: 1, wins: 1 },
    ]);
  });
});
