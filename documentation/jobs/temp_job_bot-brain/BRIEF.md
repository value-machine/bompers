# Brief — Bot brain: a computer player and a headless soak runner

Task: bot brain (orchestrator brief, 2026-12-23) · Lap: temp_job_bot-brain · Harness: v0.45.0

## Problem
Weapon balance and long-run stability can only be judged by people playing; there is no computer player that can produce balance hints or find errors and stuck states by itself.

## Success check
Two bots play a full round on a built-in level headlessly through `stepGame` alone: the same seed gives the same round, they pick up a weapon and hurt each other, and a soak over all built-in levels prints the balance table and lists every thrown error, NaN and long-stuck blob.

## In scope
- `botInput`: a pure function from game state, slot and memory to one `PlayerInput` plus the next memory. The memory is small, plain and holds the seeded random state.
- Behavior by simple local rules: fetch crates, orbs and health; each weapon at its own range; headbutt when unarmed; human-like reaction delay; no walking off edges; get out of fire; treat holes in destroyed ground as edges.
- A skill number 0–1 (reaction delay, aim error, decision rate).
- `scripts/bot-soak.mjs` (`pnpm soak:bots`), outside the default test suite: many rounds per level, report of damage and knockouts per attack and per pickup, orb points against knockout points, falls, round scores, errors, NaN, stuck blobs.
- The table over every built-in level, and which levels the bot plays badly.

## Out of scope
- Will NOT do: a lobby entry, UI, or any switch a player can reach — a later lap with an owner pick.
- Will NOT do: a pathfinder or navigation data; driving karts on purpose.
- Will NOT touch: any balance number; combat, match, arena, fire, ice and director code. Bugs found there are reported, not fixed.
- Will NOT touch: `isRestartPress` (a jump from any slot restarts): a lobby-bots lap must handle it.

## Edges
| Feature area | Loop today | Hook point | Ride / new |
|---|---|---|---|
| bots | Not found | new bounded concept: the computer player; reads slices, returns `PlayerInput` | new |
| bot-soak | Not found (the director plays scripts, needs Pixi) | new bounded concept: play rounds headlessly and measure them | new |
| shared input | `PlayerInput`, `EMPTY_PLAYER_INPUT`, `nextRandom` | the only way the bot feeds input | ride (read only) |
| match, arena, player, combat, collectibles, fixed-pickups, fire, blob-fire, dive, bombs, level-file | public `api/` files | types and queries only | ride (read only) |
| scripts, `package.json` | node scripts | one script and one `pnpm` entry, no package | ride |
| docs | `ARCHITECTURE.md` feature table, `DOC_DECISION_LOG.md` | two rows, the lap's decisions | ride |

Overrun rule (skill-loop D51): a diff that touches a feature area **not** in this table stops the lap.

## Size
M — two new small features and a script; no existing feature code changes.
Cut into laps: "Bots in the lobby" (owner pick) stays with the orchestrator.

## Decisions
DECISIONS.md. Plan: DEVELOPMENT_PLAN.md.
