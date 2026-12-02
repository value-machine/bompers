# director

## Purpose

Dev-only trailer capture. Opening the dev server with `?director=trailer` loads this feature instead of the app (`src/main.tsx`, behind `import.meta.env.DEV`, a lazy import that costs nothing without the flag). The director plays scripted shots on the real game: it stages a round (where the blobs stand, what they hold, their hearts, like a crate or a hit would), then per frame drives only the bot inputs and the camera. The sim runs at its own fixed 120 Hz step, two steps per 1/60 s frame, and the renderer gets a fixed clock, so every run draws the same frames. The match's own sound code runs on a recording engine, so the trailer hears exactly the cues the game plays. No gameplay system is changed for the trailer.

## Structure

| Layer    | Path                            | Purpose |
| -------- | ------------------------------- | ------- |
| Types    | `types/director.types.ts`       | `DirectorCamera` (centre, zoom, roll), `BotInput`, `RecordedSound` |
| Services | `services/directorSession.ts`   | The capture page: a 1920 × 1080 Pixi app with the ticker stopped, `window.__director` (`plan`, `begin`, `frame`, `sounds`, `soundBank`, `probe`) for `scripts/render-trailer.mjs`; `&width=` renders smaller previews |
| Services | `services/shotRunner.ts`        | `TrailerShot` (level, frames, pre-roll, slots, `stage`, `inputs`, `camera`) and `ShotFrame` (they name `GameState`, so they live with the runner, not in `types/`); `createShotClip`: fresh round → staging → per frame inputs, two `stepGame` steps, `renderGame` with the fixed clock and the shot's camera, camera roll on the stage, cues into the recorder |
| Services | `services/cueRecorder.ts`       | An `AudioEngine` that plays nothing and writes down each cue and held loop per trailer frame |
| Services | `services/shotKit.ts`           | Staging and camera tools the shots share (`placeBlob`, `armBlob`, `setHearts`, `endSpawnGuard`, `blendCamera`, `ramp`, `during`) |
| Services | `services/shotsWeapons.ts` (the cold open and the weapon beats), `shotsAirRoll.ts`, `shotsClash.ts`, `shotsKnockouts.ts` | The shots, by part of the trailer |
| Services | `services/celebrationScene.ts`  | The end scene drawn with the game's blob renderer (`blob-look`): the group jump freeze, star burst, confetti and the letter-by-letter title |
| Services | `services/trailerCut.ts`        | The cut: shots in order, then the end scene |
| API      | `api/directorApi.ts`            | `startDirector(host)` |

Scripts (repo root): `scripts/render-trailer.mjs` (Playwright capture: PNG frames + `sounds*.json`; `--only`, `--every`, `--probe` for tuning; frames already on disk are skipped, so a stopped render resumes) and `scripts/mix-trailer-audio.mjs` (the game's sound files at the recorded frames, per-player pitch, held loops, the music ducked by explosions → WAV). Encode with ffmpeg: `ffmpeg -framerate 60 -i <dir>/%05d.png -i mix.wav -c:v libx264 -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k out.mp4`.

## Dependencies

- `match` (`createGameState`, `stepGame`, `createGameRenderer`, `renderGame` with its optional `nowMs` and `camera`, `createMatchSound`), `level-file` (`parseLevelFile`), `level` (types), `sound` (`AudioEngine`, `SOUND_FILES`, `PLAYER_PITCH_SEMITONES`, `DEFAULT_SOUND_SETTINGS`), `blob-look` and `player` (the end scene) through their `api/` files.
- Shared: `gameTunables`, `gamePalette`, `gameFont`, `gameInputMapping` (`EMPTY_PLAYER_INPUT`).
- Consumed only by `src/main.tsx` behind the dev flag.

## Decisions

- Trailer lap (owner via the orchestrator, 2026-11-25): end scene B "group jump freeze", made a mess and close up (owner's words: less symmetry, more playfulness, each bomper a different angle, size and expression); music `final.mp3` (30.0 s, the drums double at 0:15 on the beam clash, the final hit at about 28.5 s); the game's sounds mixed under it from the recorded cues. Shot list: `documentation/jobs/temp_job_trailer/BRIEF.md`.
- Deterministic capture, not realtime recording: the software GPU runs at about 10 fps, so frames are drawn one by one at a fixed clock and read back from the canvas (about 0.2 s per 1080p frame).
- Staging writes start positions, held weapons and hearts straight into the round, as tests do; everything after that comes from inputs. The only change to the game for the director is render-side: `renderGame` takes an optional fixed clock and camera.
- The rendered mp4 is not in the repo (branch `claude/trailer-render`).
