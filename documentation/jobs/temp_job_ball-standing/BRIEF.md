# Brief — A blob lying on a ball can jump

Task: bug from the bot soak (orchestrator, 2026-12-23) · Lap: temp_job_ball-standing · Harness: v0.45.0

## Problem
A blob at rest on a ball cannot jump: in the Ball Playground pit 12 jump presses gave 0 jumps.

## Cause
Only terrain sets `grounded`, and a jump needs `grounded` or jump grace (`coyoteTimer`). `bumpPair` (physics-objects) holds the blob up on the ball but tells the controller nothing, so every press counts as an air press: one headbutt, then nothing, because the charge comes back on the ground only.

## Success check
A blob resting on a ball jumps once for every press, and never again in the air from the same rest.

## In scope
- Resting on top of any physics object refreshes jump grace, where blob and object contacts are resolved.
- The bot uses jump grace, so the soak can show the effect.

## Out of scope
- `grounded`, landings, crouch, headbutt recharge on a ball; any ball or jump number; the kart chassis.

## Edges
| Feature area | Hook point | Ride / new |
|---|---|---|
| physics-objects | `bumpPair` in `objectContacts.ts` | ride |
| match | tests of the whole step | ride |
| bots, bot-soak | jump moves while grace runs; README results | ride |

## Size
S — one condition, tests, two READMEs.

## Plan
1. Failing test: 12 presses on a ball in a pit, plus side, underneath, bounce and headbutt-charge guards (`gameSim.test.ts`). Gate: only the 12 presses fail.
2. `restsOn` + grace in `bumpPair`. Gate: match, physics-objects, karts and dive tests; 248 kart drops identical before and after.
3. Bot jumps on grace; soak on Ball Playground before and after.
