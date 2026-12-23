# Brief — Terrain tiles on the burn-out beat

Task: orchestrator request, second fix of perf-benchmark · Lap: temp_job_terrain-tile-perf · Harness: v0.45.0

## Problem
With 6 fires on Tree Grove the worst frame is mostly terrain tiles redrawn on the shared 0.25 s burn-out beat.

## Success check
`pnpm perf:bench`: fewer terrain tiles and field reads in the fire scene, with the same drawing.

## In scope
- Redraw only tiles that read a changed sample.
- Make one contour march cheaper; every layer drawn from the field gains.

## Out of scope
- Will NOT do: spread a batch over frames (changes the look).
- Will NOT touch: the simulation, the fire body, scorch.

## Edges
| Feature area | Loop today | Hook point | Ride / new |
|---|---|---|---|
| arena | dirty chunk → tiles → contour march | `terrainGrid.ts`, `terrainRenderer.ts`, `terrainSurfaces.ts` | ride |
| `scripts/perf-bench.mjs` | counts contour cells | counts field reads instead: cells no longer build corners | ride |

Fire, ice and knockout call the march and are not edited.

## Size
S.

## Plan
1. Dirty boxes per chunk. Acceptance: `terrainSurfaces.test.ts` › "should show what a view drawn from scratch shows…", `terrainGrid.test.ts` › "should report only boxes around the changed samples…". **Done**
2. One field read per sample per march. Gate: the arena, fire, ice and knockout tests; the stage snapshot below. **Done**

## Measurement
Before = main `5013b88`. Same container and method as perf-benchmark: no GPU, not a frame rate.

| Tree Grove, 6 fires | before | after |
|---|---|---|
| whole frame, median / p95 / worst ms | 10.2 / 22.1 / 103.3 | 7.2 / 17.2 / 51.4 |
| Terrain sync, worst ms | 57.0 | 11.8 |
| terrain tiles, worst / total | 26 / 1,055 | 16 / 618 |
| field reads, worst / total | 400 k / 33.4 M | 73 k / 7.3 M |

| Whole frame, median / p95 / worst ms | before | after |
|---|---|---|
| Two freeze rays during a fire | 8.1 / 14.9 / 32.7 | 6.7 / 10.8 / 22.7 |
| Bomb Meadow, waves 5 and 6 | 0.8 / 1.9 / 14.1 | 0.8 / 1.7 / 7.0 |

**Same picture:** everything on the stage (every shape's numbers, style and transform) was compared between the two versions every 15th frame of the three scenes: 282 of 283 snapshots equal to a thousandth of a unit. In the other, 168 of 201,837 numbers differ, by at most 0.00000015 of a unit: `markedRegion` caches 32-bit values and now each is read once.

## Next
The worst fire frame is now stepGame 15 ms (the burn-out batch), Fire 14, Terrain 12, pixi geometry 8. Fire is the largest steady cost (4.6 ms median).
