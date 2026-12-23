import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import { EMPTY_PLAYER_INPUT } from "@/shared/utils/gameInputMapping";
import { parseLevelFile } from "@/features/level-file/api/levelFileApi";
import { createComputerPlayers } from "@/features/computer-players/services/computerPlayers";
import { createGameState, stepGame } from "@/features/match/api/matchApi";

const parsed = parseLevelFile(readFileSync("public/levels/start-arena.html", "utf8"));
if (!parsed.ok) throw new Error("start-arena does not import");
const { level } = parsed;
/** A person who joined and stands still, and three slots without a device. */
const PEOPLE = [{ ...EMPTY_PLAYER_INPUT, connected: true }, ...Array(3).fill(EMPTY_PLAYER_INPUT)];
const dt = 1 / 120;

/** The opening of a real round against two computers. */
function play(seconds: number) {
  const state = createGameState({ level, tunables: DEFAULT_GAME_TUNABLES, opensReady: true });
  const computers = createComputerPlayers({ slots: [1, 2], skill: 0.5 }, 7);
  for (let t = 0; t < seconds; t += dt) stepGame(state, computers.join(state, PEOPLE), dt);
  return state;
}

describe("computer players", () => {
  it("should join their slots and fight a person who stands still when a real round is played", () => {
    const state = play(30);
    expect(state.players.map((player) => player.slot).sort()).toEqual([0, 1, 2]);
    expect(state.rules.scores[1]! + state.rules.scores[2]!).toBeGreaterThan(0);
  });

  it("should play the same round again when the seed is the same", () => {
    const [first, second] = [play(5), play(5)];
    const places = (state: typeof first) => state.players.map(({ x, y }) => [x, y]);
    expect(places(second)).toEqual(places(first));
  });

  it("should hand the people's inputs on untouched when nobody is a computer", () => {
    const state = createGameState({ level, tunables: DEFAULT_GAME_TUNABLES });
    expect(createComputerPlayers({ slots: [], skill: 0 }, 1).join(state, PEOPLE)).toBe(PEOPLE);
  });
});
