import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "@testing-library/react";
import { Container, Ticker, type Application } from "pixi.js";
import { renderHookWithProviders, resetPageHidden, setPageHidden } from "tests/test-utils";
import { useGameSession, type MatchSetup } from "@/features/match/hooks/useGameSession";
import {
  createGameState,
  playersInPlay,
  stepGame,
  type GameState,
} from "@/features/match/services/gameSim";
import {
  destroyGameRenderer,
  rebakeGameRenderer,
  renderGame,
} from "@/features/match/services/gameRenderer";
import { REPEATED_ERROR_LIMIT } from "@/shared/services/frameGuard";
import type { PauseLink } from "@/features/pause/api/pauseApi";
import type { PlayerState } from "@/features/player/api/playerApi";
import { useRoundResult } from "@/features/round-result/api/roundResultApi";

// The session's loop is under test: the sim and the drawing are stand-ins (jsdom has no WebGL).
vi.mock("@/features/match/services/gameRenderer", () => ({
  createGameRenderer: vi.fn(() => ({ knockout: { bursts: [] } })),
  destroyGameRenderer: vi.fn(),
  rebakeGameRenderer: vi.fn(),
  renderGame: vi.fn(),
}));
vi.mock("@/features/match/services/gameSim", () => ({
  createGameState: vi.fn(() => ({
    round: { phase: "playing", endedAt: null, winners: [] },
    timeSeconds: 0,
    tunables: { match: { restartLockSeconds: 1 }, world: {} },
    levelWarnings: [],
    players: [{ slot: 0 }, { slot: 1 }],
    survival: null,
  })),
  playersInPlay: vi.fn(() => []),
  stepGame: vi.fn(),
}));
/** A computer that hammers jump and fire, the worst it could do to a menu. */
vi.mock("@/features/bots/api/botsApi", () => ({
  createBotMemory: vi.fn(() => ({})),
  botInput: vi.fn((_view, _slot, memory: { jump?: boolean }) => ({
    input: { connected: true, jump: memory.jump !== true, fire: true },
    memory: { jump: memory.jump !== true },
  })),
}));
vi.mock("@/features/move-hints/api/moveHintsApi", () => ({
  createMoveCoach: () => ({ observe: vi.fn(() => []), newRound: vi.fn() }),
}));
vi.mock("@/features/match/services/matchSound", () => ({
  createMatchSound: () => ({ hear: vi.fn(), newRound: vi.fn(), dispose: vi.fn() }),
}));
vi.mock("@/shared/utils/gameFont", () => ({ waitForGameFont: () => Promise.resolve() }));

const SETUP = {
  level: { meta: { title: "A" } },
  levelId: "a",
  levels: [
    { id: "a", level: { meta: { title: "A" } } },
    { id: "b", level: { meta: { title: "B" } } },
    { id: "c", level: { meta: { title: "C" } } },
  ],
  tunables: { sim: { stepHz: 120, maxStepsPerFrame: 8 } },
  inputSources: [
    { kind: "keyboard", layout: "left" },
    { kind: "keyboard", layout: "right" },
    null,
    null,
  ],
} as unknown as MatchSetup;

/** A session on a real Pixi ticker, with frames driven by hand. */
async function startMatch(setup: MatchSetup = SETUP) {
  const ticker = new Ticker();
  const canvas = document.createElement("canvas");
  const render = vi.fn();
  const app = { ticker, canvas, render, stage: new Container() } as unknown as Application;
  ticker.add(app.render, app);
  let open = false;
  const pause: PauseLink = {
    isOpen: () => open,
    press: vi.fn(),
    open: vi.fn(() => {
      open = true;
    }),
  };
  const wins = new Map<string, number>();
  const onLevelPlayed = vi.fn();
  const { result, unmount } = renderHookWithProviders(() => {
    const { levels, levelId } = setup;
    const roundResult = useRoundResult({ levels, levelId, wins, onLevelPlayed });
    useGameSession(app, setup, { onExitToLobby: vi.fn(), pause, result: roundResult.link });
    return roundResult;
  });
  await act(() => Promise.resolve());
  let time = 0;
  const frame = (ms = 1000 / 60): void => act(() => ticker.update((time += ms)));
  const view = () => result.current.view;
  return { app, frame, pause, canvas, render, unmount, view, onLevelPlayed };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.mocked(renderGame).mockReset();
  vi.mocked(rebakeGameRenderer).mockReset();
  resetPageHidden();
  vi.restoreAllMocks();
});

describe("useGameSession frame errors", () => {
  it("should skip the frame, log once and play on when one frame throws", async () => {
    const { frame, pause } = await startMatch();
    vi.mocked(renderGame).mockImplementationOnce(() => {
      throw new Error("bad frame");
    });
    expect(() => frame()).not.toThrow();
    frame();
    expect(renderGame).toHaveBeenCalledTimes(2);
    expect(console.error).toHaveBeenCalledTimes(1);
    expect(pause.open).not.toHaveBeenCalled();
  });

  it("should open the pause menu when the match frame keeps throwing", async () => {
    const { frame, pause } = await startMatch();
    vi.mocked(renderGame).mockImplementation(() => {
      throw new Error("bad frame");
    });
    for (let i = 0; i < REPEATED_ERROR_LIMIT; i += 1) frame();
    expect(pause.open).toHaveBeenCalledTimes(1);
  });

  it("should open the pause menu when Pixi's own draw keeps throwing", async () => {
    const { frame, pause, render } = await startMatch();
    render.mockImplementation(() => {
      throw new Error("bad draw");
    });
    for (let i = 0; i < REPEATED_ERROR_LIMIT; i += 1) expect(() => frame()).not.toThrow();
    expect(pause.open).toHaveBeenCalledTimes(1);
  });

  it("should draw once per frame during the match and after it when the app lives on", async () => {
    const { frame, render, unmount } = await startMatch();
    frame();
    expect(render).toHaveBeenCalledTimes(1);
    unmount();
    frame();
    expect(render).toHaveBeenCalledTimes(2);
  });
});

describe("useGameSession on a level with planets (planet-keyboard-steering)", () => {
  it("should jump when the key away from the planet is tapped on a frame that runs no step", async () => {
    const { frame } = await startMatch();
    const state = vi.mocked(createGameState).mock.results.slice(-1)[0]?.value as GameState;
    state.tunables.world.sources = [{ x: 0, y: 0, radius: 100, pull: 1 }];
    const onRightSide = { slot: 0, down: { x: -1, y: 0, strength: 1 }, grounded: true };
    vi.mocked(playersInPlay).mockReturnValue([onRightSide as PlayerState]);
    const key = (type: string, code: string) =>
      window.dispatchEvent(new KeyboardEvent(type, { code }));
    frame(9);
    const steps = vi.mocked(stepGame).mock.calls.length;
    key("keydown", "KeyD");
    key("keyup", "KeyD");
    frame(2);
    expect(stepGame).toHaveBeenCalledTimes(steps);
    frame(9);
    expect(vi.mocked(stepGame).mock.calls[steps]?.[1]?.[0]).toMatchObject({ jump: true });
    vi.mocked(playersInPlay).mockReturnValue([]);
  });
});

describe("useGameSession and the browser", () => {
  it("should open the pause menu when the tab is hidden and stop listening after the match", async () => {
    const { pause, unmount } = await startMatch();
    expect(pause.open).not.toHaveBeenCalled();
    setPageHidden(true);
    expect(pause.open).toHaveBeenCalledTimes(1);
    unmount();
    setPageHidden(true);
    expect(pause.open).toHaveBeenCalledTimes(1);
  });

  it("should place the scene once when the tab is hidden before the first frame", async () => {
    setPageHidden(true);
    const { frame, pause } = await startMatch();
    expect(pause.open).toHaveBeenCalledTimes(1);
    vi.mocked(renderGame).mockImplementation((renderer) => {
      Object.assign(renderer, { camera: { centerX: 0, centerY: 0, zoom: 1 } });
    });
    frame();
    frame();
    expect(renderGame).toHaveBeenCalledTimes(1);
  });

  it("should keep the finished round when the rematch fails to start", async () => {
    const { frame } = await startMatch();
    const state = vi.mocked(createGameState).mock.results.slice(-1)[0]?.value as {
      round: { phase: string; endedAt: number };
      timeSeconds: number;
    };
    Object.assign(state, {
      round: { phase: "ended", endedAt: 0, winners: [0] },
      timeSeconds: 5,
    });
    frame();
    vi.mocked(destroyGameRenderer).mockClear();
    vi.mocked(createGameState).mockImplementationOnce(() => {
      throw new Error("no new round");
    });
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space" }));
    expect(frame).not.toThrow();
    expect(console.error).toHaveBeenCalledTimes(1);
    expect(destroyGameRenderer).not.toHaveBeenCalled();
    frame();
    expect(destroyGameRenderer).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "Space" }));
  });

  it("should tear down quietly when the app was destroyed first", async () => {
    const { app, unmount } = await startMatch();
    vi.mocked(destroyGameRenderer).mockClear();
    Object.assign(app, { ticker: null, stage: null });
    expect(unmount).not.toThrow();
    expect(destroyGameRenderer).not.toHaveBeenCalled();
  });

  it("should bake the backdrop again when the WebGL context is restored", async () => {
    const { canvas, unmount } = await startMatch();
    canvas.dispatchEvent(new Event("webglcontextrestored"));
    expect(rebakeGameRenderer).toHaveBeenCalledTimes(1);
    unmount();
    canvas.dispatchEvent(new Event("webglcontextrestored"));
    expect(rebakeGameRenderer).toHaveBeenCalledTimes(1);
  });
});

/**
 * Acceptance test of the round-flow lap, the end of a round (BRIEF.md § Success check): the wins
 * so far show, left / right picks another level and jump plays it.
 */
describe("useGameSession round result (round-flow D2, D7)", () => {
  const key = (type: "keydown" | "keyup", code: string): void =>
    void window.dispatchEvent(new KeyboardEvent(type, { code }));
  /** Ends the running round, won by P2, `seconds` ago. */
  const endRound = (seconds: number): void => {
    const state = vi.mocked(createGameState).mock.results.slice(-1)[0]?.value as object;
    Object.assign(state, {
      round: { phase: "ended", endedAt: 0, winners: [1] },
      timeSeconds: seconds,
    });
  };

  it("should play the level the players steer to when jump is pressed", async () => {
    const { frame, view, onLevelPlayed } = await startMatch();
    endRound(5);
    frame();
    expect(view()).toMatchObject({ title: "P2 wins!", sameLevel: true, unlocked: true });
    expect(view()?.wins).toEqual([
      { slot: 0, isComputer: false, wins: 0 },
      { slot: 1, isComputer: false, wins: 1 },
    ]);
    key("keydown", "KeyD");
    frame();
    key("keyup", "KeyD");
    expect(view()?.next?.id).toBe("b");
    key("keydown", "KeyW");
    frame();
    key("keyup", "KeyW");
    expect(view()).toBeNull();
    expect(onLevelPlayed).toHaveBeenCalledWith("b");
    expect(createGameState).toHaveBeenLastCalledWith(
      expect.objectContaining({ level: { meta: { title: "B" } }, opensReady: true })
    );
  });

  it("should change nothing when a stick and jump are still held from the fight", async () => {
    const { frame, view, onLevelPlayed } = await startMatch();
    key("keydown", "KeyD");
    key("keydown", "KeyW");
    frame();
    endRound(0.5);
    frame();
    expect(view()?.unlocked).toBe(false);
    endRound(5);
    for (let i = 0; i < 5; i += 1) frame();
    expect(view()).toMatchObject({ sameLevel: true, unlocked: true });
    expect(onLevelPlayed).not.toHaveBeenCalled();
    key("keyup", "KeyD");
    key("keyup", "KeyW");
  });

  it("should count a win once when the result stays on screen", async () => {
    const { frame, view } = await startMatch();
    endRound(5);
    for (let i = 0; i < 5; i += 1) frame();
    expect(view()?.wins[1]).toEqual({ slot: 1, isComputer: false, wins: 1 });
  });
});

describe("useGameSession with computers (lobby-computers D9)", () => {
  const WITH_COMPUTER = {
    ...SETUP,
    inputSources: [{ kind: "keyboard", layout: "left" }, null, null, null],
    computers: { slots: [1], skill: 0.5 },
  } as unknown as MatchSetup;
  const endRound = (): void => {
    const state = vi.mocked(createGameState).mock.results.slice(-1)[0]?.value as object;
    Object.assign(state, {
      round: { phase: "ended", endedAt: 0, winners: [1] },
      timeSeconds: 5,
    });
  };

  it("should give the sim the computer's input beside the person's", async () => {
    const { frame } = await startMatch(WITH_COMPUTER);
    frame();
    frame();
    const inputs = vi.mocked(stepGame).mock.lastCall?.[1];
    expect(inputs).toHaveLength(4);
    expect(inputs?.[0]).toMatchObject({ connected: true, fire: false });
    expect(inputs?.[1]).toMatchObject({ connected: true, fire: true });
    expect(inputs?.[2]).toMatchObject({ connected: false });
  });

  it("should wait for a person when the round is over, however hard the computer jumps", async () => {
    const { frame, view } = await startMatch(WITH_COMPUTER);
    const rounds = vi.mocked(createGameState).mock.calls.length;
    endRound();
    for (let i = 0; i < 60; i += 1) frame();
    expect(view()).toMatchObject({ title: "P2 wins!", unlocked: true });
    expect(view()?.wins).toEqual([
      { slot: 0, isComputer: false, wins: 0 },
      { slot: 1, isComputer: true, wins: 1 },
    ]);
    expect(createGameState).toHaveBeenCalledTimes(rounds);
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW" }));
    frame();
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW" }));
    expect(createGameState).toHaveBeenCalledTimes(rounds + 1);
  });
});
