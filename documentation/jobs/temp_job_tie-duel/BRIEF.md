# Brief — A tie is settled in a one-heart duel

Task: "A tense last 30 seconds: options" (owner picks of 2026-12-24, options page https://claude.ai/artifact/91UtFADQZcvvoQtJMoXT2b), lap 2 of 2 · Lap: temp_job_tie-duel · Harness: v0.45.0

## Problem
A versus round that ends level is a draw: a close round has no winner.

## Success check
At 0:00 with several top scorers, only those blobs play on, each with one heart, for at most 30 seconds. The last one standing wins; a fall and the respawn button count as out; both out in the same step, or nobody out in time, is a draw. The others watch, out of play. Nothing in the duel scores, heals or lets a late joiner in. Computers follow the same rule. Survival is unchanged.

## Out of scope
- New sounds, bot tactics for a duel, the rules before 0:00.

## Edges
| Feature area | Hook point | Ride / new |
|---|---|---|
| tie-duel | who is still in, who won | new feature |
| match | `round.duel`, `startDuel`, `stepDuelRules`, `clearForDuel`; HUD, crown and music read `round.duel` | ride |
| combat | `benchFighter`; the over-head row redraws when the maximum changes | ride |
| sound | a cue for the duel's start (`round-start` take) | ride |
| bot-soak | ties, duel length and draws in the report | ride |

## Size
M — a new round state; one feature, existing hook points.

## Plan
Tests for the duel rule and the round in the real sim first, then the hook points, then the soak, then the docs. Gate: related tests, lint, type-check, structure, arch, feature-size, one browser smoke, bot soak.
