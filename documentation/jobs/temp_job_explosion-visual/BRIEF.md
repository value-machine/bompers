# Brief: New explosion visual

Task: "New explosion visual, reused everywhere something explodes" · Lap: temp_job_explosion-visual · Branch: `claude/explosion-visual` · Size: S

## Problem

The explosion was a two-star burst that shrank away. The owner: "too simple", and not a base to iterate on. Bombs and bomb survival are coming, so the new look must be one shared explosion that scales by blast size and stays cheap with many at once.

## Success check

On the PR preview: a rocket or homing rocket that explodes shows a white flash, then round fire puffs bursting out to the blast radius that cool into white smoke puffs. A blob in the blast stands inside the cloud (puffs in front of and behind it). No star is left.

## Juice table

| Moment               | Tier                                                                                 | Sound                                | Visual                                                                                                                  | Windows                      |
| -------------------- | ------------------------------------------------------------------------------------ | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Explosion (any size) | heavy; shake scales down for a blast smaller than the rocket's, never above the tier | `explosion` (unchanged, ducks music) | flash disc 50 ms; fire puffs 200 ms; smoke puffs 460 ms; shake up to 6 px for 120 ms; no hit-stop, no squash of its own | flash, effect, linger, shake |

## Scope

- In: `effects` feature (pose maths, drawer, front layer), the layer order in `match`, the explosion shake cap, DESIGN_LANGUAGE, GAME_JUICE ledger, README.
- Out: the explosion sound; sim and damage; the hit pop star; the trailer end card's own star burst (`director/celebrationScene.ts`); a quieter sound for small blasts (no weapon has a smaller blast yet).

## Plan (as built)

1. `blastPose.ts` + test: pure shape over time, timings checked against the juice windows.
2. `blastRenderer.ts`: back and front sprite per blast from one shared unit disc.
3. `effectsRenderer.ts` swaps the star for the blast; `gameRenderer.ts` places `frontLayer` over the players.
4. `feelCues.ts`: shake scale capped at 1.
