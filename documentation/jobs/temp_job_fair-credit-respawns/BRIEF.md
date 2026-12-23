# Brief — Fair credit and respawns

Task: scoring and respawning should feel fair (orchestrator thread) · Lap: temp_job_fair-credit-respawns · Harness: v0.45.0

## Problem
Players lose kills they earned (fire on the ground, a stray uncredited hit), can respawn above a hole, and see the same bomb pattern in every rematch.

## Success check
A rival burnt by ground a player lit counts for that player; an uncredited or self-inflicted hit keeps the earlier attacker's credit for a fall; a respawn uses a spawn with ground below while one exists; two rounds with different seeds drop bombs at different places, and the same seed repeats exactly.

## In scope
- Fire on the ground carries who lit it, through the spread, to the blobs and balls it lights (finding 1).
- Only another player's hit replaces the recorded attacker (finding 2).
- Spawn choice skips spawns with no ground below; a defined fallback when none has (finding 4).
- A round seed for the bombs, new every round in the game, fixed by default in the sim (finding 5).

## Out of scope
- Will NOT do: credit for a freeze or a shove (finding 3) — parked, DECISIONS O1.
- Will NOT touch: crouching against blasts, damage numbers, scoring values, HUD, visuals, the frame loop.
- Will NOT touch: a kill by an ownerless blast or fire stays uncredited (combat README, owner v0.45.0).

## Edges
| Feature area | Loop today | Hook point | Ride / new |
|---|---|---|---|
| shared sample front | a reached sample queues its neighbours | optional `onQueued` callback (which sample queued which) | ride |
| fire | torch lights samples, front spreads | one byte per sample: the slot that lit it | ride |
| blob-fire | blob catches from ground with no attacker | `burningGroundNear` also returns the lighter | ride |
| physics-objects | ball catches from ground with no attacker | same function | ride |
| combat | `takeDamage` always overwrites the last hitter | the guard there | ride |
| match | `openSpawns`, `createGameState`, session start | ground filter, `roundSeed` | ride |
| bombs | `createBombsState(seed)` | README and one comment | ride |
| tests/test-utils | own copy of the sample index formula | shared `sampleIndexAt` test helper; the ice test keeps its own copy (outside the edges) | ride (absorbed at check, code-style F2) |

Overrun rule (skill-loop D51): a diff that touches a feature area **not** in this table stops the lap.

## Size
S — small changes in existing hook points; no new feature or cleanup.
Cut into laps: none (finding 3 waits for the owner)

## Plan
1. Failing tests per finding: `fireSim.test.ts`, `burningBlobs.test.ts`, `physicsObjects.test.ts`, `combatState.test.ts`, `spawnChoice.test.ts`, `gameSim.test.ts`.
2. Fire: `SampleFront` callback → `GroundFire.litBy` → `ignite({ bySlot })` → `burningGroundNear` → `catchFire` / `light`.
3. Combat guard. 4. Spawn ground filter. 5. Round seed.
6. READMEs of the touched features. Gate: targeted tests, then lint, type-check, arch, structure, feature-size, full tests once.

Performance: `litBy` is written only when a sample is queued; the spawn ground check runs only when a spawn is chosen, not every step; its fallback is one pass over the samples (on an empty level, four spawns: 40 ms casting down every column, 22 ms this way, both in the test runner).
