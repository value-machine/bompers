import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import type { CombatEvent, EliminationCause } from "@/features/combat/api/combatApi";
import {
  canRespawn,
  countSurvived,
  createSurvivalState,
  isLastStanding,
  joinSurvivor,
  spendLives,
  standingLives,
  survivalWinners,
  survivedScores,
} from "@/features/survival/services/survivalRound";

const LIVES = DEFAULT_GAME_TUNABLES.match.survival.lives;
let seq = 0;
const eliminated = (victimSlot: number, cause: EliminationCause = "out-of-bounds"): CombatEvent => {
  seq += 1;
  return {
    type: "playerEliminated",
    victimSlot,
    byPlayerSlot: null,
    cause,
    overkill: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    seq,
    timeSeconds: 0,
  };
};

describe("survivalRound", () => {
  it("should cost one life per elimination of any cause when players are knocked out", () => {
    const state = createSurvivalState(4, LIVES);
    const causes: EliminationCause[] = ["out-of-bounds", "rocket", "self", "crush"];
    for (const cause of causes) spendLives(state, [eliminated(0, cause)]);
    expect(state.livesLeft[0]).toBe(0);
    expect(state.out.has(0)).toBe(true);
    expect(canRespawn(state, 0)).toBe(false);
    expect(canRespawn(state, 1)).toBe(true);
  });

  it("should count each event once when the same log is read again", () => {
    const state = createSurvivalState(2, LIVES);
    const log = [eliminated(1)];
    spendLives(state, log);
    spendLives(state, log);
    expect(state.livesLeft[1]).toBe(LIVES - 1);
  });

  it("should stop counting a slot's seconds when it is out", () => {
    const state = createSurvivalState(2, 1);
    countSurvived(state, [0, 1], 1.5);
    spendLives(state, [eliminated(1)]);
    countSurvived(state, [0, 1], 2);
    expect(state.survivedSeconds).toEqual([3.5, 1.5]);
    expect(survivedScores(state)).toEqual([3, 1]);
  });

  it("should end the round with the last blob standing when two or more joined", () => {
    const state = createSurvivalState(4, 1);
    const joined = [0, 1, 2, 3];
    spendLives(state, [eliminated(1), eliminated(2)]);
    expect(isLastStanding(state, joined)).toBe(false);
    spendLives(state, [eliminated(3)]);
    expect(isLastStanding(state, joined)).toBe(true);
    expect(survivalWinners(state, joined)).toEqual([0]);
  });

  it("should end a solo round only when its player is out", () => {
    const state = createSurvivalState(4, 1);
    expect(isLastStanding(state, [0])).toBe(false);
    spendLives(state, [eliminated(0)]);
    expect(isLastStanding(state, [0])).toBe(true);
  });

  it("should call a draw only when the last two go out in the same step", () => {
    const state = createSurvivalState(2, 1);
    countSurvived(state, [0, 1], 10);
    spendLives(state, [eliminated(0), eliminated(1)]);
    expect(survivalWinners(state, [0, 1])).toEqual([0, 1]);
  });

  it("should give the win to the longer survivor alone when the last two go out in different steps", () => {
    const state = createSurvivalState(2, 1);
    countSurvived(state, [0, 1], 10);
    spendLives(state, [eliminated(0)]);
    countSurvived(state, [0, 1], 0.01);
    spendLives(state, [eliminated(1)]);
    expect(survivalWinners(state, [0, 1])).toEqual([1]);
  });

  it("should add up the lives of the standing players when some are out", () => {
    const state = createSurvivalState(3, 2);
    spendLives(state, [eliminated(0), eliminated(0), eliminated(1)]);
    expect(standingLives(state, [0, 1, 2])).toBe(3);
  });

  it("should give a late joiner the fewest lives any standing player has", () => {
    const state = createSurvivalState(3, LIVES);
    spendLives(state, [eliminated(0), eliminated(1), eliminated(1)]);
    joinSurvivor(state, 2, [0, 1]);
    expect(state.livesLeft[2]).toBe(LIVES - 2);
  });
});
