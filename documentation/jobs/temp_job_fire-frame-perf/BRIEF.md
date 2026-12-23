# Brief — The burn-out batch in the simulation

Task: orchestrator request, third fix of perf-benchmark · Lap: temp_job_fire-frame-perf · Harness: v0.45.0

## Problem
With 6 fires on Tree Grove, `burnOut` alone took 14 of the 44 ms of the worst frame: for every sample around a batch it looked through an 11 × 11 window, with a square root and two checked lookups per cell.

## Success check
`stepGame` is cheaper on burn-out frames in every one of several alternated runs, and the simulation's state is the same byte for byte.

## In scope
- `nearestEmptyDistance` and `airDistance` in the arena's `terrainGrid.ts` (also used by craters and level load).

## Out of scope
- Will NOT do: change how fire looks, spreads or burns; spread a batch over frames (owner's choice).
- Will NOT touch: the fire feature.

## Edges
| Feature area | Loop today | Hook point | Ride / new |
|---|---|---|---|
| arena | samples removed → solids bounded, air re-measured | `terrainGrid.ts` | ride |

## Size
XS.

## Plan
1. Ready-made window, nearest first, with early stops. Test: `terrainGrid.test.ts` › "should give every emptied sample the distance the solid samples in the band say…". Gate: state comparison below. **Done**

## Measurement
Tree Grove, 6 fires. Before = main `824ecc4`. Four sessions of each version, in turn, 3 runs each. Same container as perf-benchmark: no GPU, not a frame rate.

| ms, session by session | before | after |
|---|---|---|
| stepGame, worst frame | 12.8 · 16.3 · 17.6 · 18.4 | 7.6 · 10.4 · 8.5 · 10.7 |
| stepGame, mean of the 49 burn-out frames | 8.1 · 8.9 · 10.0 · 10.4 | 4.8 · 5.5 · 5.0 · 6.1 |
| whole frame, mean of the 49 burn-out frames | 27.2 · 29.6 · 32.9 · 33.4 | 25.2 · 28.8 · 25.6 · 30.7 |
| whole frame, worst | 33.8 · 43.7 · 45.2 · 52.8 | 34.9 · 46.0 · 40.8 · 48.5 |

The step's gain is clear. On the whole frame it is about 3 ms of 31 on burn-out frames; the single worst frame does not show it above the noise. The median frame is unchanged.

**Same result:** terrain field, frost, fire times, players, scores and bombs hashed every 5th frame of the three scenes: 843 of 843 equal to main. Everything drawn, every 15th frame: 283 of 283 equal.

## The Fire sync, profiled and left alone
Median 4.0 ms with 6 fires: body 2.0 (its tiles 1.6), scorch 1.1, flames 0.9. Scorch is the clearest next step: it scans every sample of the grid and redraws whenever the fire changes, also when no scorch mark did.
