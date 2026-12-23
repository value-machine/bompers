# Brief — Crouching blocks rockets, a freeze earns the knockout

Task: two owner rules of 2026-12-23 (orchestrator thread) · Lap: temp_job_crouch-and-freeze-credit · Harness: v0.45.0

## Problem
A crouching blob still loses a heart to rockets, and freezing a rival who then falls off earns nothing.

## Success check
A crouching blob keeps its hearts under rockets and homing missiles but is pushed and rolls as before; a bomb from the sky still takes a heart. A blob that falls while frozen, or within `killCreditSeconds` after the block ends, scores for the freezer; after only chill or a shove that is no hit it scores for nobody. A hit a crouch blocked still scores for its attacker. The crouch bubble stays away after a hit crouching does not help against.

## Out of scope
- Dash, kart, fire and chill numbers; bots; new looks or sounds.

## Edges
| Feature area | Hook point | Ride / new |
|---|---|---|
| combat | `hitPlayers` order, `Blast` / `Hit` / `playerHit` `ignoresCrouch`, `creditAttacker` | ride |
| ice | `chillBlob` gets `bySlot`; `IceBlob.frozenBySlot` | ride |
| match | `stepBombBlasts`, `stepIceBlocks` | ride |
| move-hints | `noteHurt` | ride |
| bot-soak | the recorder mirrors combat's credit | ride |

## Size
S — small changes in existing hook points.

## Plan
Failing tests per rule, then the hook points above, then READMEs, GDD, vision and decision log. Gate: related tests, lint, type-check, structure, arch, feature-size.
