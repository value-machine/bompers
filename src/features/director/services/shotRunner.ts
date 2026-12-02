import type { Application } from "pixi.js";
import {
  createGameRenderer,
  createGameState,
  createMatchSound,
  renderGame,
  stepGame,
  type GameRenderer,
  type GameState,
} from "@/features/match/api/matchApi";
import type { LevelDefinition } from "@/features/level/api/levelApi";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import { EMPTY_PLAYER_INPUT } from "@/shared/utils/gameInputMapping";
import type { PlayerInput, PlayerInputs } from "@/shared/types/gameInput.types";
import type { CueRecorder } from "@/features/director/services/cueRecorder";
import type { BotInput, DirectorCamera } from "@/features/director/types/director.types";

/** What a shot's script sees each frame. */
export interface ShotFrame {
  state: GameState;
  /** Recorded frame index within the shot (negative during the pre-roll). */
  frame: number;
  /** Seconds since the shot's first recorded frame (negative during the pre-roll). */
  t: number;
}

/**
 * One trailer shot on a real level: the script stages the round (where blobs stand, what they
 * hold), then drives only the inputs and the camera; the game's systems do the rest.
 */
export interface TrailerShot {
  id: string;
  /** Built-in level file in `public/levels/`. */
  levelFile: string;
  /** Recorded frames at the capture rate. */
  frames: number;
  /** Frames simulated and drawn before recording starts (lets a scene settle). */
  preRoll?: number;
  /** Player slots in the round. */
  slots: readonly number[];
  /** Staging after the players joined: positions, held weapons. Runs once, before the pre-roll. */
  stage?: (state: GameState) => void;
  /** Scripted inputs by slot for this frame. */
  inputs: (shot: ShotFrame) => Readonly<Record<number, BotInput>>;
  /** The camera for this frame; the game's own framing when left out. */
  camera?: (shot: ShotFrame) => DirectorCamera;
}

/** The capture rate: every recorded frame is 1/60 s of trailer. */
export const DIRECTOR_FPS = 60;

/** A clip the director can draw frame by frame: a shot or a drawn scene. */
export interface DirectorClip {
  frames: number;
  /** Draws recorded frame `index` (0 … frames − 1) into the app's stage. */
  drawFrame(index: number): void;
  dispose(): void;
  /** The round being played (shots only), for the capture script's text probe. */
  state?: GameState;
}

const MAX_SLOTS = 4;

/** The shot's script input for each slot, as full game inputs (slots not in the shot stay off). */
function toInputs(shot: TrailerShot, scripted: Readonly<Record<number, BotInput>>): PlayerInputs {
  return Array.from({ length: MAX_SLOTS }, (_, slot): PlayerInput => {
    if (!shot.slots.includes(slot)) return EMPTY_PLAYER_INPUT;
    return { ...EMPTY_PLAYER_INPUT, ...scripted[slot], connected: true };
  });
}

/** Scale that keeps a rolled stage covering the whole screen (no corners of nothing). */
function coverScale(roll: number, width: number, height: number): number {
  const c = Math.abs(Math.cos(roll));
  const s = Math.abs(Math.sin(roll));
  return Math.max((width * c + height * s) / width, (width * s + height * c) / height);
}

/** Rolls the whole stage about the screen centre (the camera's dutch tilt). */
export function applyCameraRoll(app: Application, roll: number): void {
  const { width, height } = app.screen;
  app.stage.pivot.set(width / 2, height / 2);
  app.stage.position.set(width / 2, height / 2);
  app.stage.rotation = roll;
  app.stage.scale.set(coverScale(roll, width, height));
}

const toCameraView = (camera: DirectorCamera) => ({
  centerX: camera.x,
  centerY: camera.y,
  zoom: camera.zoom,
});

interface ShotRun {
  state: GameState;
  renderer: GameRenderer;
}

export interface ShotClipArgs {
  app: Application;
  shot: TrailerShot;
  level: LevelDefinition;
  recorder: CueRecorder;
  /** Trailer frame of this shot's first recorded frame (sound timing). */
  firstFrame: number;
}

/**
 * Plays one scripted shot on the real game: a fresh round of the level, the script's staging,
 * then per frame the script's inputs → two fixed sim steps (120 Hz) → the game renderer at a
 * fixed clock and the script's camera → the match's sound code into the recorder.
 */
export function createShotClip({
  app,
  shot,
  level,
  recorder,
  firstFrame,
}: ShotClipArgs): DirectorClip {
  const tunables = DEFAULT_GAME_TUNABLES;
  const stepSeconds = 1 / tunables.sim.stepHz;
  const stepsPerFrame = Math.round(tunables.sim.stepHz / DIRECTOR_FPS);
  const frameSeconds = 1 / DIRECTOR_FPS;
  const state = createGameState({ level, tunables });
  const sound = createMatchSound(recorder.engine);
  const run: ShotRun = { state, renderer: createGameRenderer(app, state) };
  run.renderer.hud.root.visible = false;
  const preRoll = Math.max(1, shot.preRoll ?? 1);
  let next = -preRoll;

  // The players join on the first step; the shot then stages them.
  stepGame(state, toInputs(shot, {}), stepSeconds);
  shot.stage?.(state);

  const advance = (frame: number): void => {
    const view: ShotFrame = { state, frame, t: frame / DIRECTOR_FPS };
    const inputs = toInputs(shot, shot.inputs(view));
    for (let i = 0; i < stepsPerFrame; i += 1) stepGame(state, inputs, stepSeconds);
    const camera = shot.camera?.({ ...view, state });
    const nowMs = (firstFrame + frame) * frameSeconds * 1000;
    renderGame(run.renderer, {
      state,
      app,
      dt: frameSeconds,
      nowMs,
      camera: camera ? toCameraView(camera) : undefined,
    });
    applyCameraRoll(app, camera?.roll ?? 0);
    // Pre-roll sounds (the round start, the joins) are not part of the trailer.
    recorder.setFrame(frame < 0 ? -1 : firstFrame + frame);
    sound.hear(state, run.renderer.knockout.bursts);
  };

  return {
    state,
    frames: shot.frames,
    drawFrame: (index) => {
      while (next <= index) {
        advance(next);
        next += 1;
      }
    },
    dispose: () => {
      sound.dispose();
      app.stage.removeChildren().forEach((child) => child.destroy({ children: true }));
      applyCameraRoll(app, 0);
    },
  };
}
