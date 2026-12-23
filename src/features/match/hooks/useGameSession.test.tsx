import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "@testing-library/react";
import { Container, Ticker, type Application } from "pixi.js";
import { renderHookWithProviders, resetPageHidden, setPageHidden } from "tests/test-utils";
import { useGameSession, type MatchSetup } from "@/features/match/hooks/useGameSession";
import { createGameState } from "@/features/match/services/gameSim";
import {
  destroyGameRenderer,
  rebakeGameRenderer,
  renderGame,
} from "@/features/match/services/gameRenderer";
import { REPEATED_ERROR_LIMIT } from "@/shared/services/frameGuard";
import type { PauseLink } from "@/features/pause/api/pauseApi";

// The session's loop is under test: the sim and the drawing are stand-ins (jsdom has no WebGL).
vi.mock("@/features/match/services/gameRenderer", () => ({
  createGameRenderer: vi.fn(() => ({ knockout: { bursts: [] } })),
  destroyGameRenderer: vi.fn(),
  rebakeGameRenderer: vi.fn(),
  renderGame: vi.fn(),
}));
vi.mock("@/features/match/services/gameSim", () => ({
  createGameState: vi.fn(() => ({
    round: { phase: "playing", endedAt: null },
    timeSeconds: 0,
    tunables: { match: { restartLockSeconds: 1 } },
    levelWarnings: [],
  })),
  playersInPlay: vi.fn(() => []),
  stepGame: vi.fn(),
}));
vi.mock("@/features/move-hints/api/moveHintsApi", () => ({
  createMoveCoach: () => ({ observe: vi.fn(() => []), newRound: vi.fn() }),
}));
vi.mock("@/features/match/services/matchSound", () => ({
  createMatchSound: () => ({ hear: vi.fn(), newRound: vi.fn(), dispose: vi.fn() }),
}));
vi.mock("@/shared/utils/gameFont", () => ({ waitForGameFont: () => Promise.resolve() }));

const SETUP = {
  level: {},
  tunables: { sim: { stepHz: 120, maxStepsPerFrame: 8 } },
  inputSources: [{ kind: "keyboard", layout: "left" }, null, null, null],
} as unknown as MatchSetup;

/** A session on a real Pixi ticker, with frames driven by hand. */
async function startMatch() {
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
  const { unmount } = renderHookWithProviders(() =>
    useGameSession(app, SETUP, { onExitToLobby: vi.fn(), pause })
  );
  await act(() => Promise.resolve());
  let time = 0;
  const frame = (): void => ticker.update((time += 1000 / 60));
  return { app, frame, pause, canvas, render, unmount };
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
    expect(frame).not.toThrow();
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
    for (let i = 0; i < REPEATED_ERROR_LIMIT; i += 1) expect(frame).not.toThrow();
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
    Object.assign(state, { round: { phase: "ended", endedAt: 0 }, timeSeconds: 5 });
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
