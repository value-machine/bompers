import { useEffect, useRef } from "react";
import { UPDATE_PRIORITY, type Application, type Ticker } from "pixi.js";
import { waitForGameFont } from "@/shared/utils/gameFont";
import { advanceFixedStep, createFixedStepClock } from "@/shared/services/gameLoop";
import { guardFrame } from "@/shared/services/frameGuard";
import { createGameInputReader } from "@/shared/services/gameInputService";
import { inputSourceKey, mergeButtonPresses } from "@/shared/utils/gameInputMapping";
import { watchPageHidden } from "@/shared/utils/pageVisibility";
import type { LevelDefinition } from "@/features/level/api/levelApi";
import type { PlayerInputs, SlotSources } from "@/shared/types/gameInput.types";
import type {
  LevelChoice,
  RoundOutcome,
  RoundResultLink,
} from "@/features/round-result/api/roundResultApi";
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
import {
  createComputerPlayers,
  type ComputerPlayers,
  type ComputerSetup,
} from "@/features/computer-players/api/computerPlayersApi";
import { isPastRestartLock, isRestartPress } from "@/features/match/services/matchRules";
import { useAudioEngine, type AudioEngine } from "@/features/sound/api/soundApi";
import { createMatchSound } from "@/features/match/services/matchSound";
import { planetsOf } from "@/shared/utils/localDown";
import {
  createStickSteering,
  getSteeringSetting,
  type StickSteering,
} from "@/features/planet-steering/api/planetSteeringApi";
import { createPausableInput, type PauseLink } from "@/features/pause/api/pauseApi";

// Pixi nulls these on destroy although the types say they are always set.
const isAppAlive = (app: Application): boolean =>
  (app.ticker as Ticker | null) !== null && (app.stage as Application["stage"] | null) !== null;

/** Everything a match needs from the lobby: level, settings and who plays which slot. */
export interface MatchSetup {
  level: LevelDefinition;
  /** Library id of `level`, and every level the round result can offer after it. */
  levelId: string;
  levels: readonly LevelChoice[];
  /** Engine tunables with the lobby's settings applied; the level's settings go on top. */
  tunables: GameTunables;
  /** Slot → device; null slots stay empty, or are a computer's. */
  inputSources: SlotSources;
  /** The slots computers play; left out = none. */
  computers?: ComputerSetup;
}

const NO_COMPUTERS: ComputerSetup = { slots: [], skill: 0 };

/** Where the round stands for the rematch / lobby choice. */
const roundLockOf = (state: GameState) => {
  const { round, timeSeconds } = state;
  return {
    phase: round.phase,
    secondsSinceEnd: timeSeconds - (round.endedAt ?? timeSeconds),
    lockSeconds: state.tunables.match.restartLockSeconds,
  };
};

/** Who plays which slot of a match: people by device, computers by slot. */
type MatchCast = Pick<MatchSetup, "inputSources"> & { computers: ComputerSetup };

/** How the finished round ended, for the result screen. */
function outcomeOf(state: GameState, { inputSources, computers }: MatchCast): RoundOutcome {
  const players = state.players.flatMap(({ slot }): RoundOutcome["players"] => {
    if (computers.slots.includes(slot)) {
      return [{ slot, winsKey: `computer:${slot}`, isComputer: true }];
    }
    const source = inputSources[slot];
    return source ? [{ slot, winsKey: inputSourceKey(source), isComputer: false }] : [];
  });
  const alone = players.length === 1 ? players[0] : undefined;
  return {
    winners: state.round.winners,
    players,
    soloSurvivalSeconds:
      alone && !alone.isComputer ? (state.survival?.survivedSeconds[alone.slot] ?? null) : null,
  };
}

/** Level authors (often AI agents) see what was corrected; the game still runs. */
const warnAboutLevel = ({ levelWarnings }: GameState): void => {
  if (levelWarnings.length > 0) console.warn("Level warnings:", levelWarnings);
};

/** How long a session waits for Fredoka before it starts with the fallback face (visual-pass D5). */
const FONT_WAIT_MS = 1500;

/** A new seed for every round, so a rematch never repeats the last one's bombs. */
const drawRoundSeed = (): number => Math.floor(Math.random() * 2 ** 32);

interface SessionDeps {
  app: Application;
  engine: AudioEngine;
  exitRef: { current: () => void };
  pause: PauseLink;
  result: RoundResultLink;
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
  level: LevelDefinition;
  state: GameState;
  renderer: GameRenderer;
  computers: ComputerPlayers;
  steering: StickSteering;
  /** The people's inputs as the sim got them last; null before the round's first step. */
  steered: PlayerInputs | null;
  /** Shows and steers the round's result once it is over. */
  driveResult: (steer: number) => void;
}

/**
 * Runs a frame's sim steps; the computers decide anew on every one, and the people's sticks and
 * keys are read anew too, as a blob turns on its way round a planet. A frame without a step reads
 * nothing: a key press must reach the sim. Returns the people's inputs as the sim got them last.
 */
function stepRound(
  round: Round,
  sampled: PlayerInputs,
  { steps, stepSeconds, resumed }: { steps: number; stepSeconds: number; resumed: boolean }
): PlayerInputs {
  const { state, computers, steering } = round;
  if (resumed) steering.resume(sampled);
  for (let i = 0; i < steps; i += 1) {
    round.steered = steering.steer(getSteeringSetting().current(), sampled, {
      bodies: playersInPlay(state),
      isRound: isRoundLevel(state),
    });
    stepGame(state, computers.join(state, round.steered), stepSeconds);
  }
  return round.steered ?? sampled;
}

const isRoundLevel = (state: GameState): boolean => planetsOf(state.tunables.world).length > 0;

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

/**
 * The result screen of one round, called once per frame: nothing while it plays; then the result
 * comes up once, unlocks after the restart lock and takes the players' steering.
 */
function createResultDriver(result: RoundResultLink, state: GameState, cast: MatchCast) {
  let shown = false;
  return (steer: number): void => {
    const lock = roundLockOf(state);
    if (lock.phase !== "ended") return;
    if (!shown) result.show(outcomeOf(state, cast));
    shown = true;
    if (!isPastRestartLock(lock)) return;
    result.unlock();
    if (steer !== 0) result.steer(steer);
  };
}

/** Starts matches of `setup` on a live app; returns the teardown. */
function startSession(
  { app, engine, exitRef, pause, result }: SessionDeps,
  setup: MatchSetup
): () => void {
  const { tunables, inputSources, computers = NO_COMPUTERS } = setup;
  const stepSeconds = 1 / tunables.sim.stepHz;
  const [sound, coach] = [createMatchSound(engine), createMoveCoach(inputSources)];
  /** A fresh round on `level` with the same settings; its first frame cues the round start. */
  const startRound = (level: LevelDefinition): Round => {
    const roundSeed = drawRoundSeed();
    const state = createGameState({ level, tunables, opensReady: true, roundSeed });
    warnAboutLevel(state);
    const renderer = createGameRenderer(app, state, { computerSlots: computers.slots });
    // Last: a round that fails to start must not replay the finished one's sounds.
    sound.newRound();
    coach.newRound();
    return {
      level,
      state,
      renderer,
      computers: createComputerPlayers(computers, roundSeed),
      steering: createStickSteering(),
      steered: null,
      driveResult: createResultDriver(result, state, { inputSources, computers }),
    };
  };
  let round = startRound(setup.level);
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

  /**
   * Drives the result of a finished round. True when this frame's jump press (then consumed) or a
   * click on Play started the next one.
   */
  const restartIfPressed = (inputs: PlayerInputs, steer: number): boolean => {
    round.driveResult(steer);
    const pressed = isRestartPress({
      ...roundLockOf(round.state),
      inputs,
      previous: previousInputs,
    });
    if (!pressed && !result.takePlay()) return false;
    // The new round first: if it fails to start, the finished one is still there to show.
    const finished = round;
    round = startRound(result.chosen()?.level ?? finished.level);
    result.started();
    destroyGameRenderer(finished.renderer);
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
    const restarted = restartIfPressed(inputs, frame.steer);
    previousInputs = inputs;
    if (restarted) return;
    const steered = stepRound(round, inputs, {
      steps: advance.steps,
      stepSeconds,
      resumed: frame.resumed,
    });
    renderGame(round.renderer, {
      state: round.state,
      app,
      dt: frameSeconds,
      moveHints: coach.observe(round.state, {
        players: playersInPlay(round.state),
        inputs: steered,
        keysFollowDown: isRoundLevel(round.state) && getSteeringSetting().current() === "stick",
      }),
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
 * frame. After a round ends `result` shows how; past the restart lock left / right pick its next
 * level, a jump press starts a fresh round there with the same settings, and a back press calls
 * `onExitToLobby`. While `pause` is open the
 * match holds (see `createPausableInput`); a hidden tab or repeated frame errors open it. A
 * restored WebGL context gets its baked textures again. Everything is created in the effect and
 * torn down in its cleanup, so a StrictMode remount starts a clean session.
 */
export function useGameSession(
  app: Application | null,
  setup: MatchSetup,
  {
    onExitToLobby,
    pause,
    result,
  }: { onExitToLobby: () => void; pause: PauseLink; result: RoundResultLink }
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
        stop = startSession({ app, engine, exitRef, pause, result }, setup);
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [app, engine, setup, pause, result]);
}
