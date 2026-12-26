# effects

## Purpose

Visual feedback drawn from sim events (DESIGN_LANGUAGE § 5 step 6, § 6): explosions (the shared blast every explosion uses), impact pops where a rocket or blast hits a player (dive hits draw their own pop in `features/dive`), and debris in the destroyed cells' colour swatch where terrain is destroyed. Presentation only: it reads the combat event log and never changes game state. Drawn under rockets and players, so effects never cover a player outline; the one exception is the front puffs of a blast, on their own layer over the players.

## Structure

| Layer    | Path                                                 | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Services | `services/effectsRenderer.ts`                        | `createEffectsView`, `syncEffectsView(view, { events, timeSeconds, zoom })`: one sprite per event `seq` while it is live (blast 460 ms, pop 220 ms, debris 500 ms); per frame only transforms and alpha change                                                                                                                                                                                                           |
| Services | `services/blastPose.ts`, `services/blastRenderer.ts` | The shared explosion: `blastPose(age, { radius, seed })` (flash, hub, core, seven puffs with their hearts; `BLAST_TIMING`), `createBlastSprite(side)` / `placeBlastSprite` for the `back` and `front` sprite of a blast                                                                                                                                                                                                  |
| Services | `services/feelCues.ts`                               | Game-feel cues: `readFeelCues(state, { events, bodies, nowMs, feel, … })` reads new combat events (by `seq`) and roll-bounce counters per rendered frame → camera-shake kicks (hits, back hits ×`hardHitScale`, explosions by radius up to the tier, roll bounces by speed), per-player hit flashes (`hitFlashAmount`: hold, then fade; back hits stronger; gentler under reduced motion) and a hit-stop after back hits |
| Services | `services/hurtPose.ts`                               | `hurtBlobPoses(hits, { nowMs, hurt })`: the hurt pose per hurt player (squash wide springing back over `feel.hurt.squash.seconds`, eyes shut for `eyesShutSeconds`); `hurtPoseAt` for one age                                                                                                                                                                                                                            |
| API      | `api/effectsApi.ts`                                  | Public seam                                                                                                                                                                                                                                                                                                                                                                                                              |

Seams for later work:

- **Motion polish:** landing smoke goes here, keyed by its events (the elimination goo is the `knockout` feature). Hit flash, screen shake and hit-stop are built (`feelCues.ts`); tunables `feel`.
- **Sound:** reads the same events in its own module; nothing here plays audio.

## Dependencies

- `camera` (shake kicks) through its `api/` file; players are read through a structural `FeelBody` slice, so no `player` import.
- `combat` (`CombatEvent` type; `terrainDestroyed.colorId` picks the debris swatch from `gamePalette.terrainSwatch`) through its `api/` file.
- `pixi.js`, `src/shared/config/gamePalette.ts`, `src/shared/utils/{outlineWidth,displaySync,shapeGeometry}.ts`.
- Consumed by `match` (`gameRenderer.ts` places the layer).

- `src/shared/utils/debugInk.ts`: the effect ink colour (`?debugInk=1` tints it; fire-black-flash diagnosis).

## Decisions

- **One explosion for everything that explodes** (owner, explosion-visual D1: the "Popcorn cloud", picked from three options; the earlier two-star burst is gone). Any blast is one `explosion` event; `blastPose.ts` turns its age, radius and `seq` into disc positions and sizes (pure, tested), `blastRenderer.ts` draws them. A new exploding thing (a bomb, a crate) emits the event and gets the look, shake and sound; it never draws its own.
- A blast wraps around a blob (owner, explosion-visual D5: "it looks like the explosion is behind vs around the bompers"): three of the seven puffs sit on `EffectsView.frontLayer`, which `match` places over the players; everything else stays under them.
- Built for many blasts at once (bomb survival): every disc is one shared unit circle (`GraphicsContext`), created once per blast; per frame only positions, scales and tints change. The ink line is a second disc one outline width bigger under each colour disc, so the outline width follows the zoom without a rebuild.
- No radius ring, and the same fire colours for every blast, whoever fired (owner, explosion-visual D2–D3).
- The explosion shake never goes above the heavy tier: blast radius ÷ the rocket's, capped at 1 (owner, explosion-visual D4; was capped at 1.5).
- Split from `combat` (visual-pass): effects are a separate reason to change (look and motion) from fighting rules, and kept combat's services within budget.
- Game-feel cues live here (game-feel D3): they are event-driven feedback like the other effects; the camera owns only the shake math, the player only how a flash and a wobble are drawn.
- Debris is deterministic per event `seq` (no RNG in render), so the same event always looks the same.
- Stroke widths are the zoom-clamped effect width at the moment the effect appears; effects live too briefly to rebuild on zoom.
- A crush (`playerEliminated`, cause `crush`) kicks a heavy-tier shake, the back-hit size, since a crush has no hit of its own (moving-parts B3).
- A `playerHit` flagged `bonus` (a shattered ice block, freeze-ray buff B) reads as hard: back-hit shake, flash and hit-stop (heavy tier).
- Getting hurt (owner, hurt-feedback D1, 2026-11-20): a `playerHit` with `damage` 0 (a crouched hit) is blocked — no flash, shake, hit-stop or pop, a grey ring instead. A hit that takes chunks throws one chunk in the victim's colour per damage point (`feel.hurt.chunkSeconds`) and drives the hurt pose (`hurtPose.ts`: squash wide springing back, eyes shut) that the match lays over the blob's other overlays.
- The lost chunks are hearts (owner, health-pickups D2): the shared `drawInkHeart` with the shared ink line, so they match the HUD and over-head hearts.
- The chunks fly with the shared `flyOff` motion (`src/shared/utils/flyOff.ts`), which the over-head bar also uses when it scatters on a knockout (death-health-bar D2).
- The helmet rocks to the victim's own side, also when it hangs under a planet (planet-gravity).
- Debris and hurt chunks fly up from the ground and fall back toward it, by `downAt` where the event happened (planet-gravity).
