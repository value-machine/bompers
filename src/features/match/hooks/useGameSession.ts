import { useEffect, useRef } from "react";
import { UPDATE_PRIORITY, type Application, type Ticker } from "pixi.js";
import { waitForGameFont } from "@/shared/utils/gameFont";
import { advanceFixedStep, createFixedStepClock } from "@/shared/services/gameLoop";
import { guardFrame } from "@/shared/services/frameGuard";
import { createGameInputReader } from "@/shared/services/gameInputService";
import { mergeButtonPresses } from "@/shared/utils/gameInputMapping";
import { watchPageHidden } from "@/shared/utils/pageVisibility";
import type { LevelDefinition } from "@/features/level/api/levelApi";
import type { PlayerInputs, SlotSources } from "@/shared/types/gameInput.types";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import { createMoveCoach } from "@/features/move-hints/api/moveHintsApi";
import {
  createGameState,
  playersInPlay,
  stepGame,
  type GameState,
} from "@/features/match/services/gameSim";
import {
  createGameRenderer,
  destroyGameRenderer,
  rebakeGameRenderer,
  renderGame,
  type GameRenderer,
} from "@/features/match/services/gameRenderer";
import { isPastRestartLock, isRestartPress } from "@/features/match/services/matchRules";
import { useAudioEngine, type AudioEngine } from "@/features/sound/api/soundApi";
import { createMatchSound } from "@/features/match/services/matchSound";
import { createPausableInput, type PauseLink } from "@/features/pause/api/pauseApi";

// Pixi nulls these on destroy although the types say they are always set.
const isAppAlive = (app: Application): boolean =>
  (app.ticker as Ticker | null) !== null && (app.stage as Application["stage"] | null) !== null;

/** Everything a match needs from the lobby: level, settings and who plays which slot. */
export interface MatchSetup {
  level: LevelDefinition;
  /** Engine tunables with the lobby's settings applied; the level's settings go on top. */
  tunables: GameTunables;
  /** Slot → device; null slots stay empty. */
  inputSources: SlotSources;
}

/** Where the round stands for the rematch / lobby choice. */
const roundLockOf = (state: GameState) => {
  const { round, timeSeconds } = state;
  return {
    phase: round.phase,
    secondsSinceEnd: timeSeconds - (round.endedAt ?? timeSeconds),
    lockSeconds: state.tunables.match.restartLockSeconds,
  };
};

/** Level authors (often AI agents) see what was corrected; the game still runs. */
const warnAboutLevel = ({ levelWarnings }: GameState): void => {
  if (levelWarnings.length > 0) console.warn("Level warnings:", levelWarnings);
};

/** How long a session waits for Fredoka before it starts with the fallback face (visual-pass D5). */
const FONT_WAIT_MS = 1500;

interface SessionDeps {
  app: Application;
  engine: AudioEngine;
  exitRef: { current: () => void };
  pause: PauseLink;
}

/**
 * Runs `onFrame` and Pixi's own draw behind a guard each, so an error in either skips a frame
 * instead of stopping the ticker; errors that keep coming open the pause menu, where players can
 * try on or leave for the lobby. Returns the stop, which hands the draw back to Pixi.
 */
function runGuardedFrames(
  app: Application,
  onFrame: (ticker: Ticker) => void,
  onRepeatedErrors: () => void
): () => void {
  const { ticker } = app;
  const frame = guardFrame(onFrame, onRepeatedErrors);
  const draw = guardFrame(() => app.render(), onRepeatedErrors);
  ticker.remove(app.render, app);
  ticker.add(frame);
  ticker.add(draw, undefined, UPDATE_PRIORITY.LOW);
  return () => {
    if (!isAppAlive(app)) return;
    ticker.remove(frame);
    ticker.remove(draw);
    ticker.add(app.render, app, UPDATE_PRIORITY.LOW);
  };
}

interface Round {
  state: GameState;
  renderer: GameRenderer;
}

/** Paused before the round's first frame (tab hidden at the start): places its scene once. */
function placeUndrawnRound(app: Application, { state, renderer }: Round): void {
  if (!renderer.camera) renderGame(renderer, { state, app, dt: 0 });
}

/** Listens for a hidden tab and a restored WebGL context; returns the stop. */
function watchBrowser(
  app: Application,
  on: { hidden: () => void; contextRestored: () => void }
): () => void {
  // Kept: a destroyed app has no canvas any more.
  const { canvas } = app;
  const stopWatching = watchPageHidden((hidden) => {
    if (hidden) on.hidden();
  });
  // Pixi listens first (since init), so the new context is ready to bake with.
  canvas.addEventListener("webglcontextrestored", on.contextRestored);
  return () => {
    stopWatching();
    canvas.removeEventListener("webglcontextrestored", on.contextRestored);
  };
}

/** Starts matches of `setup` on a live app; returns the teardown. */
function startSession({ app, engine, exitRef, pause }: SessionDeps, setup: MatchSetup): () => void {
  const { level, tunables, inputSources } = setup;
  const stepSeconds = 1 / tunables.sim.stepHz;
  const [sound, coach] = [createMatchSound(engine), createMoveCoach(inputSources)];
  /** A fresh round on the same level and settings; its first frame cues the round start. */
  const startRound = (): Round => {
    const state = createGameState({ level, tunables });
    warnAboutLevel(state);
    sound.newRound();
    coach.newRound();
    return { state, renderer: createGameRenderer(app, state) };
  };
  let round = startRound();
  const input = createGameInputReader(window, inputSources);
  const sampleFrame = createPausableInput(input, { pause, sources: inputSources });
  let clock = createFixedStepClock();
  let previousInputs: PlayerInputs = [];
  let unstepped: PlayerInputs | null = null;

  /** True when this frame's back press (round over, past the lock) left for the lobby. */
  const exitIfPressed = (pressed: boolean): boolean => {
    if (!pressed || !isPastRestartLock(roundLockOf(round.state))) return false;
    exitRef.current();
    return true;
  };

  /** True when this frame's jump press restarted the round (that press is then consumed). */
  const restartIfPressed = (inputs: PlayerInputs): boolean => {
    const restart = isRestartPress({
      ...roundLockOf(round.state),
      inputs,
      previous: previousInputs,
    });
    if (!restart) return false;
    // The new round first: if it fails to start, the finished one is still there to show.
    const finished = round.renderer;
    round = startRound();
    destroyGameRenderer(finished);
    return true;
  };

  const onFrame = (ticker: Ticker): void => {
    const frameSeconds = ticker.deltaMS / 1000;
    const frame = sampleFrame();
    // Paused: no steps, no round timer, no cues; the last frame stays on screen.
    if (!frame) return placeUndrawnRound(app, round);
    // Out of a pause: no catch-up burst for the time the menu was open.
    if (frame.resumed) clock = createFixedStepClock();
    const advance = advanceFixedStep(clock, frameSeconds, {
      stepSeconds,
      maxSteps: tunables.sim.maxStepsPerFrame,
    });
    clock = advance.clock;
    if (exitIfPressed(frame.back)) return;
    // A frame that runs no step (display faster than the sim) hands its presses to the next one.
    const inputs = unstepped ? mergeButtonPresses(unstepped, frame.inputs) : frame.inputs;
    unstepped = advance.steps === 0 ? inputs : null;
    const restarted = restartIfPressed(inputs);
    previousInputs = inputs;
    if (restarted) return;
    for (let i = 0; i < advance.steps; i += 1) stepGame(round.state, inputs, stepSeconds);
    renderGame(round.renderer, {
      state: round.state,
      app,
      dt: frameSeconds,
      moveHints: coach.observe(round.state, { players: playersInPlay(round.state), inputs }),
    });
    // After the render: the knockouts step there, so a splat is heard on the frame it shows.
    sound.hear(round.state, round.renderer.knockout.bursts);
  };

  const stops = [
    runGuardedFrames(app, onFrame, pause.open),
    watchBrowser(app, {
      hidden: pause.open,
      contextRestored: () => rebakeGameRenderer(app, round.renderer),
    }),
  ];
  return () => {
    stops.forEach((stop) => stop());
    input.dispose();
    sound.dispose();
    // usePixiApp's cleanup runs first on unmount and destroys the app (ticker, stage, children);
    // only a still-live app (a session restart on the same app) needs manual teardown.
    if (isAppAlive(app)) destroyGameRenderer(round.renderer);
  };
}

/**
 * Runs matches of `setup` on a ready Pixi app (nothing until it is ready; a new setup object
 * restarts the match): input → fixed steps of `stepGame` → render, once per Pixi ticker
 * frame. After a round ends (past the restart lock), a jump press starts a fresh round on the
 * same level and settings, and a back press calls `onExitToLobby`. While `pause` is open the
 * match holds (see `createPausableInput`); a hidden tab or repeated frame errors open it. A
 * restored WebGL context gets its baked textures again. Everything is created in the effect and
 * torn down in its cleanup, so a StrictMode remount starts a clean session.
 */
export function useGameSession(
  app: Application | null,
  setup: MatchSetup,
  { onExitToLobby, pause }: { onExitToLobby: () => void; pause: PauseLink }
): void {
  const exitRef = useRef(onExitToLobby);
  exitRef.current = onExitToLobby;
  const engine = useAudioEngine();

  useEffect(() => {
    if (!app) return undefined;
    let cancelled = false;
    let stop: (() => void) | null = null;
    // Pixi Text rasterises with the face available at creation: wait for Fredoka first.
    void waitForGameFont(FONT_WAIT_MS).then(() => {
      if (!cancelled && isAppAlive(app))
        stop = startSession({ app, engine, exitRef, pause }, setup);
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [app, engine, setup, pause]);
}
