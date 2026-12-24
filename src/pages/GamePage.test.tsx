import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "tests/test-utils";
import { GamePage } from "./GamePage";

// Pixi needs WebGL/WebGPU, which jsdom lacks; the page test checks the shell only.
vi.mock("@/shared/hooks/usePixiApp", () => ({ usePixiApp: () => null }));

// The real list changes with what bots can play: the page is tested with one closed level.
vi.mock("@/features/lobby/services/peopleOnlyLevels", () => ({
  PEOPLE_ONLY_LEVELS: new Set(["piston-works"]),
}));

const level = (url: string): string =>
  readFileSync(path.join(process.cwd(), "public", url), "utf8");

/** Runs queued animation frames (the lobby polls input once per frame). */
const nextFrame = async (): Promise<void> => {
  await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
};

const tap = async (code: string): Promise<void> => {
  fireEvent.keyDown(window, { code });
  await nextFrame();
  fireEvent.keyUp(window, { code });
  await nextFrame();
};

/** Parsing every built-in level takes jsdom about a second, longer on a busy machine. */
const levelsLoaded = () => screen.findByText("Start Arena", {}, { timeout: 4000 });

/** A clock that moves 60 ms with every frame. */
const clockedFrames = () => {
  let now = performance.now();
  vi.spyOn(performance, "now").mockImplementation(() => now);
  return async (count: number): Promise<void> => {
    for (let i = 0; i < count; i += 1) {
      now += 60;
      await nextFrame();
    }
  };
};

describe("GamePage", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => Promise.resolve(new Response(level(url), { status: 200 })))
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("should open on the lobby with four empty slots and the first built-in level", async () => {
    renderWithProviders(<GamePage />, { withRouter: false });
    expect(screen.getByRole("heading", { name: /who's playing/i })).toBeInTheDocument();
    expect(screen.getAllByText(/to join/).length).toBeGreaterThan(0);
    await levelsLoaded();
    expect(screen.getByRole("button", { name: /load level/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /join to start/i })).toBeDisabled();
  });

  it("should join two keyboard players and start the match when the first confirms again", async () => {
    renderWithProviders(<GamePage />, { withRouter: false });
    await levelsLoaded();
    await tap("Space");
    await tap("Enter");
    expect(screen.getByTestId("player-slot-0")).toHaveAttribute("data-joined", "true");
    expect(screen.getByTestId("player-slot-1")).toHaveAttribute("data-joined", "true");
    await tap("KeyF");
    expect(screen.getByTestId("game-canvas-host")).toBeInTheDocument();
    expect(screen.queryByTestId("lobby-screen")).not.toBeInTheDocument();
  });

  it("should add a computer by pointer, close people-only levels and start with one press", async () => {
    renderWithProviders(<GamePage />, { withRouter: false });
    await levelsLoaded();
    const tabs = () => screen.getByTestId("lobby-world-tabs");
    fireEvent.click(await screen.findByTestId("lobby-world-tab-city-rooftops"));
    expect(screen.getByTestId("lobby-level-strip")).toHaveTextContent("Piston Works");
    await tap("Space");
    expect(screen.queryByTestId("lobby-row-computerSkill")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "More computers" }));
    expect(screen.getByTestId("player-slot-1")).toHaveAttribute("data-computer", "true");
    expect(screen.getByRole("img", { name: "Skill: Normal" })).toBeInTheDocument();
    expect(screen.getByTestId("lobby-row-computerSkill")).toBeInTheDocument();
    // Its only level is people-only: the lobby moved on, and the tab does nothing.
    expect(screen.getByTestId("lobby-level-strip")).not.toHaveTextContent("Piston Works");
    fireEvent.click(screen.getByTestId("lobby-world-tab-city-rooftops"));
    expect(tabs().querySelector("[aria-pressed='true']")).not.toHaveTextContent("City");
    await tap("KeyF");
    expect(screen.getByTestId("game-canvas-host")).toBeInTheDocument();
  });

  it("should not start with computers alone when the only person's pad is unplugged", async () => {
    let isPressed = false;
    const button = () => ({ pressed: isPressed, value: Number(isPressed), touched: isPressed });
    const pad = () => ({
      index: 0,
      connected: true,
      mapping: "standard",
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, (_, index) =>
        index === 0 ? button() : { pressed: false, value: 0, touched: false }
      ),
    });
    let pads: unknown[] = [pad()];
    vi.stubGlobal("navigator", { ...navigator, getGamepads: () => pads });
    renderWithProviders(<GamePage />, { withRouter: false });
    await levelsLoaded();
    await nextFrame();
    isPressed = true;
    pads = [pad()];
    await nextFrame();
    fireEvent.click(screen.getByRole("button", { name: "More computers" }));
    const start = () => screen.getByRole("button", { name: "Start match (2 players)" });
    expect(start()).toBeEnabled();
    pads = [];
    await nextFrame();
    await nextFrame();
    expect(start()).toBeDisabled();
  });

  it("should start a player alone only when Start is held for a second", async () => {
    renderWithProviders(<GamePage />, { withRouter: false });
    await levelsLoaded();
    const frames = clockedFrames();
    await tap("Space");
    await tap("Space");
    fireEvent.keyDown(window, { code: "Space" });
    await frames(10);
    fireEvent.keyUp(window, { code: "Space" });
    await frames(10);
    expect(screen.getByTestId("lobby-screen")).toBeInTheDocument();
    fireEvent.keyDown(window, { code: "Space" });
    await frames(20);
    expect(screen.getByTestId("game-canvas-host")).toBeInTheDocument();
    fireEvent.keyUp(window, { code: "Space" });
  });

  it("should start a player alone when the pointer holds the button and reset when it lets go", async () => {
    renderWithProviders(<GamePage />, { withRouter: false });
    await levelsLoaded();
    const frames = clockedFrames();
    await tap("Space");
    const button = screen.getByRole("button", { name: /hold to play alone/i });
    fireEvent.pointerDown(button);
    await frames(8);
    expect(screen.getByTestId("lobby-start-hold").style.width).not.toBe("0%");
    fireEvent.pointerUp(window);
    await frames(15);
    expect(screen.getByTestId("lobby-screen")).toBeInTheDocument();
    fireEvent.pointerDown(button);
    await frames(20);
    expect(screen.getByTestId("game-canvas-host")).toBeInTheDocument();
  });
});
