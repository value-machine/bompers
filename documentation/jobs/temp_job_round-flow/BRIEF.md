# Brief — How a round starts and ends

Task: Between rounds and first minutes (options page picks 2A and 3A) · Lap: temp_job_round-flow · Harness: v0.45.0

## Problem
A single player starts by accident, a fight begins before anyone has found their blob, and after a round nobody sees who is ahead or can change level without 11 presses.

## Success check
Alone, a tap on Start does nothing and one second of holding starts; every round, rematches included, opens with a safe "Ready… GO!" while the clock waits; after a round the result shows the wins so far, left / right picks another level and jump plays it.

## In scope
- Lobby: with one player Start needs a one-second hold (keys, pad and pointer); with two or more one press.
- Sim: an opening ready phase. Players move; no damage, knockout, scoring, bombs, drops or clock until GO.
- HUD: "Ready…" and "GO!", a ring in the player colour round each blob until GO.
- Result overlay in place of the canvas banner: winner, wins per player, level picture with left / right, jump = play, back = lobby. Solo survival: time and best, kept in this browser.

## Out of scope
- Will NOT do: teaching bubbles or the hint line (another thread), new sounds, survival bests per setting, match length in rounds.
- Will NOT touch: the signature of `stepGame`, `src/config/app-tasks.json`, protected files.

## Edges
| Feature area | Loop today | Hook point | Ride / new |
|---|---|---|---|
| round-result | not found | wins, best times, level choice, overlay | new — its own concept, and match services are at their file budget |
| match | sim starts at once; HUD banner; jump = same level | `gameSim` opening phase, `hudRenderer`, `gameRenderer` ring, `useGameSession`, `GameView` | ride |
| lobby | confirm on Start starts | `lobbyMenu` effect, `LobbyScreen`, `LobbyMenu`, `useLobbyInput`, `useLobby.matchSetup` | ride |
| pause | hands the match a back press | `pausableInput` also hands on left / right | ride |
| blob-look | blob drawing on the canvas | takes the lobby's `BlobBadge` (second consumer) | ride |
| combat | — | `fighterFor` on its api (one export) | ride |
| page, shared config, docs | — | `GamePage` keeps the wins; `match.readySeconds`; DESIGN_LANGUAGE, GAME_JUICE, GDD-facing READMEs | ride |

Overrun rule (skill-loop D51): a diff that touches a feature area **not** in this table stops the lap.

## Size
M (small). Cut into laps: none; split into a start PR and an end PR if review finds it too big.

## Plan
Conflict & compliance: no protected files, packages or server data. Lobby D5 (jump = rematch, back = lobby) stays. Pause D1 (any player in the match drives the shared menu) and D5 (pause opens over the result) apply.
1. Failing tests: `gameSim.test.ts` § opening, `lobbyMenu` / `GamePage` hold, `round-result` services, `useGameSession` level change.
2. Sim opening phase, then HUD text and rings. Gate: type-check, targeted tests.
3. `round-result` feature, session and page wiring, banner removed. Gate: same.
4. Lobby hold. Gate: same.
5. READMEs, ARCHITECTURE, DESIGN_LANGUAGE, GAME_JUICE. Gate: loop-check list, one headless smoke run.

## Decisions
DECISIONS.md D1–D12.

## Notes during development
- Status: steps 1–5 done.
- Smoke on the real app (headless, state read from the page): a tap alone keeps the lobby; a held key and a held pointer start; solo survival shows time and best; one push after the lock picks the next level, a push during the lock does nothing; jump plays it and the lobby follows; two players see 0 and 1 win. No console errors.
- Review (one read-only agent for all rules, to save tokens): a high jump over solid ground at GO went back to its spawn (the shadow scan stops at 240 units), and a friend joining during a pointer hold would start the match on release. Both fixed. `keepFocus` and the `m:ss` text were third and later copies, now in `shared/utils`.
- A level that fails to start leaves the result up, so players can steer to another one.
