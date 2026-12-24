# Brief — The leader wears a crown, the clock jumps at 0:30

Task: "A tense last 30 seconds: options" (owner picks of 2026-12-24, options page https://claude.ai/artifact/91UtFADQZcvvoQtJMoXT2b), lap 1 of 2 · Lap: temp_job_leader-crown · Harness: v0.45.0

## Problem
Nobody sees who leads a versus round, and only the music says that the last 30 seconds have started.

## Success check
Whoever leads wears a crown on the helmet from the first lead to the end; it hops to a new leader; every top scorer wears one when some but not all share the lead; nobody does while all scores are equal. It covers neither the hearts nor a computer's antenna, standing, crouched or rolling. At 0:30 the clock gets bigger and orange and stays so. Survival is unchanged.

## Out of scope
- Scoring (the owner keeps it as it is), sounds, the one-heart duel on a tie (lap 2).

## Edges
| Feature area | Hook point | Ride / new |
|---|---|---|
| blob-look | `leaderCrown.ts` (who wears one, the hop), crown shape in `blobShapes.ts`, `syncPlayersView` `crownedSlots` | new + ride |
| match | `leadingSlots` in `matchRules.ts`, `gameRenderer.ts`, `syncTimer` in `hudRenderer.ts` | ride |
| shared | `roundClockLook` beside `clockText`, palette `crown` | ride |

## Size
S — drawing only; the sim does not change.

## Plan
Tests for the leader rule, the clock look, the crown's clearances and its hop; then the hook points above; then the docs. Gate: related tests, lint, type-check, structure, arch, feature-size, one browser smoke.
