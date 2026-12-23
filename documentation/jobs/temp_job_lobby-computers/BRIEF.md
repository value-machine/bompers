# Brief — Computer players in the lobby

Task: Computer players in the lobby (owner picks, options page "Computer player options", 2026-12-23) · Lap: temp_job_lobby-computers · Harness: v0.45.0

## Problem
A person alone, or two on the couch, has no opponents to fill the round. The brain exists (`bots`) but nobody can switch it on.

## Success check
A person joins, adds a computer on the "Computers" row, presses Start once and plays a round against it; people-only levels cannot be reached while a computer has joined, in the lobby or on the result screen; only a person starts the next round.

## In scope
- Menu rows "Computers" (0–3) and "Computer skill" (Easy / Normal / Hard, shown while a computer has joined), by keys, pad and pointer.
- A computer takes the next free place; a person who joins a full lobby takes a computer's place; at least one person.
- Antenna on the helmet: lobby, round, result, loose helmet.
- People-only levels, as one list in one file; greyed out, skipped by every way to pick a level.
- The match plays the computers through `botInput`.

## Out of scope
- Will NOT touch: `features/bots`, `features/bot-soak` (another thread), any balance number, protected files.
- Will NOT do: bots driving menus, per-computer skill, a watch-only round.

## Edges
| Feature area | Hook point | Ride / new |
|---|---|---|
| lobby | slots, rows, level choice, view, cards | ride |
| match | `MatchSetup.computers`; inputs per sim step; round outcome | ride |
| round-result | computers in the outcome and the wins | ride |
| blob-look, knockout | antenna on the helmet | ride |
| bots | `createBotMemory`, `botInput` | ride (read only) |
| docs | READMEs, DESIGN_LANGUAGE, decision log, ARCHITECTURE | ride |

## Size
M — four features, no new one.

## Plan
1. Lobby rules (`lobbySlots`, `lobbyMenu`, `lobbyView`): tests first. Gate: lobby tests.
2. Match: the small `computer-players` feature turns people's inputs into everyone's, once per sim step. Computers are not in `inputSources`, so pause, key bubbles, result steering and the restart press never see them. Gate: match tests, one real round without a screen.
3. Antenna, cards, rows, result. Gate: component tests, one headless smoke run.
4. Docs, review by one reviewer, gates, PR.
