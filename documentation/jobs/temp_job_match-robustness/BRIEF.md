# Brief — A match survives a long evening

Task: match robustness (orchestrator thread) · Lap: temp_job_match-robustness · Harness: v0.45.0

## Problem
Players who play for hours can lose a match to one thrown error, to video memory that grows every rematch, to a tab switch, or to a lost WebGL context.

## Success check
A frame that throws is skipped and the next one runs; after repeated errors the pause menu opens; the number of live textures is the same after every round; hiding the tab opens the pause menu; the backdrop has pixels again after a context loss.

## Confirmed on unmodified code (a2e4330)
1. Frame error: Pixi's `Ticker._tick` requests the next animation frame only after `update()` returns, so one throw ends it. By reading the code.
2. Leak: headless Chromium, 12 rounds. GL textures 8 → 63 (+5 a round: 4 baked, 1 sky), Pixi cache 1 → 12. Nothing else on the stage grows.
3. Hidden tab: no visibility handling in match, pause or sound. By reading the code.
4. Context loss (`WEBGL_lose_context`): real. Clouds, far band, ceiling and particles read 0 after the restore; sky, terrain, HUD come back by themselves (they have a source to upload again).

## In scope
- Guard around the session's frame and Pixi's own draw; logged once; repeated errors open the pause menu (it has Main menu).
- The backdrop owns and frees what it baked; the sky stays out of Pixi's global cache.
- Hidden tab opens the pause menu (which holds the music); the lobby music holds while hidden too.
- The backdrop is baked again after a context restore.

## Out of scope
- Will NOT do: performance tuning, results screen, a new error screen — excluded.
- Will NOT do: errors while a match is being created (before its first frame) — deferred.
- Will NOT touch: how the game looks or plays; `src/config/app-tasks.json`.

## Edges
| Feature area | Loop today | Hook point | Ride / new |
|---|---|---|---|
| match | ticker → onFrame → render | `useGameSession`, `gameRenderer` (destroy, re-bake) | ride — composition root |
| backdrop | baked once per round, never freed | `backdropRenderer` create / sync | ride — add destroy and re-bake |
| pause | opens on a player's press | `PauseLink.open`, reducer action `open` | ride |
| sound | `useMusicTrack` plays the lobby music | same hook, `setMusicPaused` | ride |
| shared | `gameLoop.ts` | new `services/frameGuard.ts`, `utils/pageVisibility.ts` | new — match services are at their 10-file budget, and visibility has two consumers |

## Size
S. Cut into laps: none.

## Plan
Conflict & compliance: no protected files, packages or stored data. Pause's old brief left "pause on tab blur" out of its lap; that was scope, not a recorded owner decision.
1. Failing tests: `useGameSession.test.tsx` (acceptance), `frameGuard.test.ts`, `backdropRenderer.test.ts`, pause and sound cases.
2. Build shared pieces, backdrop, pause, sound, then the session.
3. READMEs. Gate: tooling list of loop-check, then one headless smoke run (texture count, context loss, injected error, hidden tab).

## Decisions
DECISIONS.md D1–D6.

## Notes during development
- Status: steps 1–3 done.
- The first texture counter counted the empty slots Pixi leaves in `managedTextures`; counting `createTexture` / `deleteTexture` calls gives old cleanup 7 → 62 live textures over 12 rounds, new cleanup 2 after every round.
- Smoke on the real app: a failed frame is skipped, repeated errors and a hidden tab open the menu, clouds have the same pixels before and after a context loss while paused.
- Other bands, disc and base sprites read 0 in the extraction before the loss as well, so only the clouds are proven by pixels in the smoke run; they all go through the same re-bake.
- Review (one read-only agent for all rules, instead of one per rule, to save tokens): a match paused before its first frame showed an unplaced scene, and a rematch that failed to start lost the finished round. Both fixed, with tests.
- Follow-up, outside the edges: the dev-only trailer director (`director/services/shotRunner.ts`) still clears its stage without freeing the baked textures.
