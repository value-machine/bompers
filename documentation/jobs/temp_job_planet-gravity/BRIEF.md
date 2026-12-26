# Brief — Planet gravity, lap 1: groundwork

Task: "Positional gravity and multi-planet levels" · Lap: temp_job_planet-gravity · Harness: v0.45.0

## Problem
Every system assumes down is +y, so a level cannot have planets.

## Success check
One place answers which way is down and how strong; the player's body and the balls ask it; recorded rounds on existing levels are equal to main at every step.

## Out of scope
- Will NOT do: gravity sources, level syntax, any change in play (lap 2).
- Will NOT touch: karts, flames, way-finding and bots, bomb survival.

## Edges
| Feature area | Hook point | Ride / new |
|---|---|---|
| shared | `localDown.ts` | new |
| player | `playerBody.ts` split out of the controller; `player.down` | new file |
| arena, combat, dive, ice, match, physics-objects | read `bodyCenter`, `down`, `gripUnderFeet` | ride |

## Size
M — wide but mechanical.

## Laps
1. Groundwork (this one).
2. Walk and jump on planets: gravity role in the level file and prompt, controller in the body's own frame, pose, spawns. Check: a standing blob does not creep where the pull tilts; jumps between planets are predictable. Start from the numbers the owner played.
3. The control setting (D7, D16).
4. Everything that falls or flies: 4a what players pick up and shoot (crates, orbs, balls, bombs, rockets; D17–D21), 4b debris, goo and knockouts.
5. The drain, the first planet level, the full prompt section.
6. Computer players on planets.

Numbers the owner played (options page): pull of a planet at distance h from its centre = `(R' / h) ^ 1.3`, at most the level's gravity in total, with R' = radius + 14 and h never under R'; the drain counts as R' 75 and swallows within 30. Rockets keep their speed and turn with 1150 units / s² × the pull. Level 1600 × 1000: planets at (460, 570) r 200, (1030, 330) r 130, (1190, 790) r 105, drain at (815, 850).

Still +y in the blob's own code, for lap 2: the axis-separated moves and wall / ceiling checks in `playerController.ts`, the boxes, `restingY`, `wallBeside` and `groundBelow` in `playerBody.ts`, the riding feet point in `movers`.

## Lap 2 as built

Success check: on every side of a planet a blob stands still without creeping, runs all the way round without leaving the ground, and jumps between planets; existing levels stay equal to main.

Measured on the planet test level: standing, creep 0 on every side, straight on the surface. Full laps both ways on all three planets, never off the ground. Out of a rocket crater on foot in 0.5 to 0.6 s on every side (summed pulls all the way down left half of the rims too steep, D13). Jumps from 72 places per planet: without steering 1.9 to 2.1 s on average, 4.4 s at most; holding jump and right all the way 2.9 to 3.9 s, 10.2 s at most (D15). The options page gives 1.9 to 2.0 s and 1.9 to 2.9 s, there with the drain. A jump on a lone planet of radius 160 rises almost 1000 units; under radius ~62 it never comes back.

Left for the next laps: rockets, crates, orbs, bombs and debris still go straight or down the page (fourth lap); flames on blobs and the key bubbles sit above the blob on the screen; karts.
