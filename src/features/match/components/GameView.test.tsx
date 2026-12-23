import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen } from "@testing-library/react";
import { Container, Ticker, type Application } from "pixi.js";
import {
  renderHookWithProviders,
  renderWithProviders,
  resetPageHidden,
  setPageHidden,
} from "tests/test-utils";
import { GameView } from "@/features/match/components/GameView";
import type { MatchSetup } from "@/features/match/hooks/useGameSession";
import { useAudioEngine } from "@/features/sound/api/soundApi";
import { REPEATED_ERROR_LIMIT } from "@/shared/services/frameGuard";

const fail = vi.hoisted(() => (): never => {
  throw new Error("broken frame");
});
const pixi = vi.hoisted(() => ({ app: null as unknown }));

// Everything the loop runs is broken here; input, the pause menu and the guard are the real ones.
vi.mock("@/shared/hooks/usePixiApp", () => ({ usePixiApp: () => pixi.app }));
vi.mock("@/features/match/services/gameRenderer", () => ({
  createGameRenderer: () => ({ knockout: { bursts: [] } }),
  destroyGameRenderer: () => undefined,
  renderGame: fail,
}));
vi.mock("@/features/match/services/gameSim", () => ({
  createGameState: () => ({
    round: { phase: "playing", endedAt: null },
    timeSeconds: 0,
    tunables: { match: { restartLockSeconds: 1 } },
    levelWarnings: [],
  }),
  stepGame: fail,
}));
vi.mock("@/shared/utils/gameFont", () => ({ waitForGameFont: () => Promise.resolve() }));

const setupFor = (source: object): MatchSetup =>
  ({
    level: {},
    levelId: "a",
    levels: [],
    tunables: { sim: { stepHz: 120, maxStepsPerFrame: 8 } },
    inputSources: [source, null, null, null],
  }) as unknown as MatchSetup;

const D_PAD_UP = 12;
const PAD_A = 0;

/** Mounts a match whose every frame and draw throws. */
async function brokenMatch(source: object) {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  const pad = { connected: true, mapping: "standard", index: 0, axes: [0, 0, 0, 0], buttons };
  Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => [pad] });
  const ticker = new Ticker();
  const canvas = document.createElement("canvas");
  pixi.app = { ticker, canvas, render: fail, stage: new Container() } as unknown as Application;
  const onExitToLobby = vi.fn();
  renderWithProviders(
    <GameView
      setup={setupFor(source)}
      wins={new Map()}
      onLevelPlayed={vi.fn()}
      onExitToLobby={onExitToLobby}
    />
  );
  await act(() => Promise.resolve());
  let time = 0;
  const frames = (count: number): void =>
    act(() => {
      for (let i = 0; i < count; i += 1) ticker.update((time += 1000 / 60));
    });
  const tapPad = (button: number): void => {
    buttons[button] = { pressed: true, value: 1 };
    frames(1);
    buttons[button] = { pressed: false, value: 0 };
    frames(1);
  };
  const tapKey = (code: string): void => {
    window.dispatchEvent(new KeyboardEvent("keydown", { code }));
    frames(1);
    window.dispatchEvent(new KeyboardEvent("keyup", { code }));
    frames(1);
  };
  return { frames, tapPad, tapKey, onExitToLobby };
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "getGamepads");
  resetPageHidden();
  vi.restoreAllMocks();
});

describe("GameView when every frame throws", () => {
  it("should reach the lobby through Main menu when the player uses a gamepad", async () => {
    const match = await brokenMatch({ kind: "gamepad", padIndex: 0 });
    expect(screen.queryByTestId("pause-menu")).not.toBeInTheDocument();
    match.frames(REPEATED_ERROR_LIMIT);
    expect(screen.getByTestId("pause-menu")).toBeInTheDocument();
    // The draw goes on failing under the open menu.
    match.frames(REPEATED_ERROR_LIMIT * 2);
    expect(
      screen.getByText("Hold Q / Backspace / Back: respawn · Esc / Start: pause · M: sound on/off")
    ).toBeInTheDocument();
    match.tapPad(D_PAD_UP);
    expect(screen.getByTestId("pause-row-mainMenu")).toHaveAttribute("aria-current", "true");
    expect(match.onExitToLobby).not.toHaveBeenCalled();
    match.tapPad(PAD_A);
    expect(match.onExitToLobby).toHaveBeenCalledTimes(1);
  });

  it("should reach the lobby through Main menu when the player uses the keyboard", async () => {
    const match = await brokenMatch({ kind: "keyboard", layout: "left" });
    match.frames(REPEATED_ERROR_LIMIT);
    match.tapKey("KeyW");
    match.tapKey("KeyF");
    expect(match.onExitToLobby).toHaveBeenCalledTimes(1);
  });
});

describe("GameView music hold", () => {
  /** A match on the app's own engine; `held` is the last thing the music was told. */
  async function hiddenMatch() {
    const { result } = renderHookWithProviders(() => useAudioEngine());
    const setPaused = vi.spyOn(result.current, "setMusicPaused");
    await brokenMatch({ kind: "keyboard", layout: "left" });
    act(() => setPageHidden(true));
    return { held: () => setPaused.mock.calls.slice(-1)[0]?.[0] };
  }
  const resume = (): void => void fireEvent.click(screen.getByRole("button", { name: "Resume" }));

  it("should stay held until Resume when the player comes back to the tab", async () => {
    const { held } = await hiddenMatch();
    expect(held()).toBe(true);
    act(() => setPageHidden(false));
    expect(screen.getByTestId("pause-menu")).toBeInTheDocument();
    expect(held()).toBe(true);
    resume();
    expect(held()).toBe(false);
  });

  it("should stay held until the tab is back when the menu closes while hidden", async () => {
    const { held } = await hiddenMatch();
    resume();
    expect(held()).toBe(true);
    act(() => setPageHidden(false));
    expect(held()).toBe(false);
  });
});
