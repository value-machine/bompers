import { Application } from "pixi.js";
import { PLAYER_PITCH_SEMITONES, SOUND_FILES } from "@/features/sound/api/soundApi";
import { parseLevelFile } from "@/features/level-file/api/levelFileApi";
import type { LevelDefinition } from "@/features/level/api/levelApi";
import { GAME_PALETTE } from "@/shared/config/gamePalette";
import { waitForGameFont } from "@/shared/utils/gameFont";
import { createCueRecorder, type CueRecorder } from "@/features/director/services/cueRecorder";
import { createShotClip, type DirectorClip } from "@/features/director/services/shotRunner";
import type { GameState } from "@/features/match/api/matchApi";
import type { TrailerShot } from "@/features/director/services/shotRunner";
import type { RecordedSound } from "@/features/director/types/director.types";

/** One entry of a cut: a scripted shot on a level, or a scene the director draws itself. */
export type CutEntry =
  | { kind: "shot"; shot: TrailerShot }
  | {
      kind: "scene";
      id: string;
      frames: number;
      create: (app: Application, firstFrame: number, recorder: CueRecorder) => DirectorClip;
    };

/** What the capture script calls on `window.__director`. */
export interface DirectorControls {
  /** The cut: ids and frame counts in order. */
  plan: { id: string; frames: number }[];
  /** Sets up entry `index` (loads its level the first time). */
  begin(index: number): Promise<void>;
  /** Advances to the entry's recorded frame `frame`; returns it as a PNG data URL when `capture`. */
  frame(frame: number, capture: boolean): string | null;
  /** Every sound the match code played so far, by trailer frame. */
  sounds(): RecordedSound[];
  /** The game's sound files and per-slot pitch, so the mix plays exactly what the game would. */
  soundBank(): { files: Readonly<Record<string, readonly string[]>>; pitch: readonly number[] };
  /** A one-line text summary of the shot's round (positions, health, states) for tuning scripts. */
  probe(): string;
}

declare global {
  interface Window {
    __director?: DirectorControls;
  }
}

const levelCache = new Map<string, LevelDefinition>();

async function loadLevel(fileName: string): Promise<LevelDefinition> {
  const cached = levelCache.get(fileName);
  if (cached) return cached;
  const response = await fetch(`/levels/${fileName}`);
  const result = parseLevelFile(await response.text());
  if (!result.ok) throw new Error(`Level ${fileName} did not load`);
  levelCache.set(fileName, result.level);
  return result.level;
}

/** Output scale from the URL (`&width=960` for quick previews); 1920 × 1080 by default. */
const outputScale = (params: URLSearchParams): number => Number(params.get("width") ?? 1920) / 1920;

/**
 * The director page: a fixed-size canvas with no UI, driven entirely by the capture script
 * through `window.__director`. Nothing here runs unless the page was opened with `?director=`.
 */
export async function startDirectorSession(
  host: HTMLElement,
  cut: readonly CutEntry[]
): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const zoom = outputScale(params);
  const app = new Application();
  await app.init({
    width: 1920,
    height: 1080,
    resolution: zoom,
    background: GAME_PALETTE.sky.top,
    antialias: true,
    autoStart: false,
    preserveDrawingBuffer: true,
  });
  app.ticker.stop();
  host.appendChild(app.canvas);
  await waitForGameFont(4000);

  const recorder = createCueRecorder();
  const firstFrames = cut.reduce<number[]>(
    (starts, entry, i) => [...starts, (starts[i] ?? 0) + entryFrames(entry)],
    [0]
  );
  let clip: DirectorClip | null = null;

  window.__director = {
    plan: cut.map((entry) => ({ id: entryId(entry), frames: entryFrames(entry) })),
    begin: async (index) => {
      clip?.dispose();
      const entry = cut[index];
      const firstFrame = firstFrames[index] ?? 0;
      if (entry.kind === "scene") {
        clip = entry.create(app, firstFrame, recorder);
        return;
      }
      const level = await loadLevel(entry.shot.levelFile);
      clip = createShotClip({ app, shot: entry.shot, level, recorder, firstFrame });
    },
    frame: (frame, capture) => {
      clip?.drawFrame(frame);
      if (!capture) return null;
      app.renderer.render(app.stage);
      return app.canvas.toDataURL("image/png");
    },
    sounds: () => recorder.sounds.filter((sound) => sound.frame >= 0),
    soundBank: () => ({ files: SOUND_FILES, pitch: PLAYER_PITCH_SEMITONES }),
    probe: () => (clip?.state ? describeRound(clip.state) : ""),
  };
}

/** Rounded positions, velocities and fighter state of every player: enough to tune a script by text. */
function describeRound(state: GameState): string {
  return state.players
    .map((p) => {
      const fighter = state.combat.fighters.get(p.id);
      const flags = [
        p.grounded ? "g" : "a",
        p.rollSource ? `roll:${p.rollSource}` : "",
        `dive:${state.dive.motions[p.id]?.phase ?? "-"}`,
        fighter?.eliminated ? "KO" : "",
        fighter?.weapon ? `${fighter.weapon.itemId}:${fighter.weapon.ammo.toFixed(1)}` : "",
      ].filter(Boolean);
      const r = Math.round;
      return `p${p.slot}(${r(p.x)},${r(p.y)} v${r(p.vx)},${r(p.vy)} h${fighter?.health ?? "?"} ${flags.join(" ")})`;
    })
    .join(" ");
}

const entryId = (entry: CutEntry): string => (entry.kind === "shot" ? entry.shot.id : entry.id);
const entryFrames = (entry: CutEntry): number =>
  entry.kind === "shot" ? entry.shot.frames : entry.frames;
