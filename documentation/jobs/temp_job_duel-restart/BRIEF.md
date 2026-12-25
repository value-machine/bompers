# Brief — A double knockout starts the duel again

Task: owner's answer of 2026-12-25 on the one-heart duel (#188) · Lap: temp_job_duel-restart · Harness: v0.45.0

## Problem
Two blobs headbutting each other head-on end a duel in a draw, while the duel is there to give a winner.

## Success check
When the last blobs in a duel go out in the same step, those blobs come back as at the first start and fight on; the 30 seconds of the whole duel run on. Time up is a draw, and so is a double knockout with no time left for the intro and the spawn protection. "One heart!" and its cue come again, the final music plays on.

## Out of scope
- New sounds, bot tactics, the length of the duel.

## Edges
| Feature area | Hook point | Ride / new |
|---|---|---|
| tie-duel | `startNextBout`, `bouts`, `boutAt` | ride |
| match | `stepDuelRules`, `sendDuelistsIn` (the first start uses it too); HUD words and sound snapshot read the bout | ride |
| sound, bot-soak | the cue per bout; restarts in the report | ride |

## Size
S — the existing duel state starts another bout.

## Plan
Tests in the real sim, the hook points, forced ties with bots, docs. Gate: related tests, lint, type-check, structure, arch, feature-size, one browser smoke.
