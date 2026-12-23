# Brief — Players learn the moves while playing

Task: teaching bubbles (orchestrator thread) · Lap: temp_job_teaching-bubbles · Harness: v0.45.0

## Problem
New players get one 12 px line at the bottom of the screen, which nobody on a couch can read and which leaves out the headbutt, the bash up, wall jump, rocket jump and crouch.

## Success check
In a real sim match, a player's bubble asks for run, jump, again in the air and headbutt in that order with that player's own keys; each one goes once the move is done and stays gone after a rematch; wall jump, rocket jump and crouch are asked for only when they are useful.

## Owner pick
Option 1A "Bubbles over your own blob" on https://claude.ai/artifact/JLg9g8Vcq8n9QkfpfusyTN (sent 2026-12-23, no note). Page facts that bind: words `run`, `jump`, `again in the air`, `headbutt`, `jump off the wall`; one bubble at a time; the wall bubble goes before the basics and only while airborne on the wall; cream bubble, ink line, white key caps, tail to the blob; caps are the first key of each binding.

## In scope
- New feature `move-hints`: which move each player should see, what counts as done, the bubble's look and layout.
- Key names read from the input bindings (`KEYBOARD_LAYOUTS`, and the pad's buttons, which become one exported layout the mapping itself uses).
- The hint line in `GameView.tsx` goes.

## Out of scope
- Will NOT do: roll and right-stick aim as lessons of their own (not in 1A; the pad's rocket-jump bubble does name the right stick), a moves page, remapping, sounds (need a listening page).
- Will NOT touch: the sim, the HUD's look, round start and end (round-flow thread), `src/config/app-tasks.json`.

## Edges
| Feature area | Loop today | Hook point | Ride / new |
|---|---|---|---|
| move-hints | Not found | — | new — one concept, own vocabulary |
| match | session: input → `stepGame` → `renderGame` | session: `coach.observe` after the steps; `RenderFrame.moveHints` (optional: the trailer has none); one layer between world and HUD; `hudBandHeight` exported | ride |
| combat | over-head hearts placed in `combatRenderer` | export where the row's top is (`healthRowTop`) | ride — one source for the bubble to sit above |
| pause | menu ends with a resume line | one more text line in `PauseMenu.tsx` (added in build, D12) | ride |
| shared | `gameInputMapping.ts` | pad buttons as data + new `gameInputLabels.ts` | ride + new |

## Size
S (as the page says). Cut into laps: none.

## Plan
Conflict & compliance: no protected file, package, stored data or sim change. `match/services` is at its 10-file budget, so nothing new goes there. Fixed canvas colours (match-rules D7). Deterministic: the coach only reads.

1. Acceptance test, failing first: `src/features/match/hooks/moveHints.test.ts` (real sim + coach); unit tests `gameInputLabels.test.ts`, `bubbleLayout.test.ts`.
2. Shared: pad layout as data, key labels.
3. `move-hints`: `moveLessons.ts` (ordered list: useful when, done when), `moveCoach.ts` (memory per device, time limits), `bubbleLayout.ts` (pure), `keyBubbleRenderer.ts`.
4. Hook-up in match and combat; remove the hint line.
5. READMEs, ARCHITECTURE, GAME_JUICE ledger, DESIGN_LANGUAGE § 7. Gate: tooling list, then one headless smoke run reading logged values.

Juice table:

| Moment | Tier | Sound | Visual |
|---|---|---|---|
| Bubble appears | — | silent (no new sounds in this lap; needs a listening page) | pop-in, back-out 150 ms (`squash`) |
| Bubble goes (move done, or no longer useful) | — | silent; the move itself is heard | pop-out 1.3 → 0 over 150 ms (`squash`), the lost heart's pop |

## Decisions
DECISIONS.md D1–D12.

## Notes during development
- Status: steps 1–5 done. Added edge: `sound` (two words in a comment and its README named the removed hint line).
- Smoke (one headless run, logged values): layer order, own keys per player, run → jump → again in the air, no console errors. The second press in the air did not register there (script timing in a slow software-rendered browser); the real-sim test covers it at normal and at the slowest frame rate the session allows.
- The bubble renderer was split into smaller functions after that run; `keyBubbleRenderer.test.ts` covers it, not the browser.
- Gap, reported to the orchestrator: respawn (Q / Backspace / Back), pause (Esc / Start) and sound (M) were only shown in the removed line; the orchestrator put them in the pause menu (D12).
- Review (one read-only agent for all rules): a held menu press taught "jump", an old hit was brought up after a respawn, bubbles ran ahead of their blobs during a hit-stop, D3's wording did not cover an armed player, and a palette comment sat on the wrong line. All fixed, the first two with tests.
