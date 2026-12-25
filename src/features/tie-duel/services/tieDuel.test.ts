import { describe, expect, it } from "vitest";
import type { CombatEvent } from "@/features/combat/api/combatApi";
import {
  createTieDuel,
  duelWinners,
  isDuelDecided,
  isInDuel,
  noteDuelOuts,
  startNextBout,
} from "@/features/tie-duel/services/tieDuel";

const out = (victimSlot: number, seq: number, timeSeconds: number): CombatEvent => ({
  type: "playerEliminated",
  victimSlot,
  byPlayerSlot: null,
  cause: "out-of-bounds",
  overkill: false,
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  seq,
  timeSeconds,
});
const duelOf = (...slots: number[]) => createTieDuel({ slots, startedAt: 180, afterSeq: 10 });

describe("tieDuel", () => {
  it("should end on the last blob standing when three were tied", () => {
    const duel = duelOf(0, 1, 3);
    noteDuelOuts(duel, [out(1, 11, 185)]);
    expect(isDuelDecided(duel)).toBe(false);
    noteDuelOuts(duel, [out(1, 11, 185), out(0, 12, 190)]);
    expect(isDuelDecided(duel)).toBe(true);
    expect(duelWinners(duel)).toEqual([3]);
  });

  it("should ignore knockouts from before the duel", () => {
    const duel = duelOf(0, 1);
    noteDuelOuts(duel, [out(0, 10, 179.9)]);
    expect(isInDuel(duel, 0)).toBe(true);
  });

  it("should end on those that went out last when nobody is left", () => {
    const duel = duelOf(0, 1, 2);
    noteDuelOuts(duel, [out(2, 11, 184), out(0, 12, 190), out(1, 13, 190)]);
    expect(isDuelDecided(duel)).toBe(true);
    expect(duelWinners(duel)).toEqual([0, 1]);
  });

  it("should be a draw between those still standing when its time runs out", () => {
    const duel = duelOf(0, 1, 2);
    noteDuelOuts(duel, [out(2, 11, 184)]);
    expect(duelWinners(duel)).toEqual([0, 1]);
  });

  it("should count only the new bout's knockouts when it starts again", () => {
    const duel = duelOf(0, 1, 2);
    const log = [out(2, 11, 184), out(0, 12, 190), out(1, 13, 190)];
    noteDuelOuts(duel, log);
    startNextBout(duel, { slots: duelWinners(duel), boutAt: 190, afterSeq: 13 });
    noteDuelOuts(duel, log);
    expect([0, 1, 2].filter((slot) => isInDuel(duel, slot))).toEqual([0, 1]);
    expect(duel).toMatchObject({ bouts: 2, startedAt: 180, boutAt: 190 });
    noteDuelOuts(duel, [...log, out(0, 14, 195)]);
    expect(duelWinners(duel)).toEqual([1]);
  });

  it("should count a slot that was not tied as out of the duel", () => {
    expect(isInDuel(duelOf(0, 1), 2)).toBe(false);
  });
});
