# Brief — Four-player frame-cost benchmark

Task: orchestrator request (no backlog row: the orchestrator owns `app-tasks.json`) · Lap: temp_job_perf-benchmark · Harness: v0.45.0

## Problem
The north star asks for a stable 60 fps with 4 players, but nothing committed measures a frame, so no fix can be proven.

## Success check
`pnpm perf:bench` steps real level files with 4 scripted players through three scenes and prints, per scene, median / p95 / worst ms for `stepGame` and for each view sync, plus counts that come out identical on every run of the same code.

## In scope
- The benchmark script, outside the default test suite.
- Scenes: Tree Grove with 6 fires; Bomb Meadow in its late waves; two freeze rays during a fire.
- The first fix its numbers prove, if small, with the picture unchanged.

## Out of scope
- Will NOT do: anything that changes the look (owner choice: reported, not built).
- Will NOT do: claim a frame rate; the container has no GPU.
- Will NOT touch: backdrop textures, the game loop guard (another thread); the simulation's behaviour; `app-tasks.json`.

## Edges
| Feature area | Loop today | Hook point | Ride / new |
|---|---|---|---|
| `scripts/`, `package.json` scripts | no frame measurement | `scripts/perf-bench.mjs` loads the game through Vite, like `sync-level-kit.mjs` | new |
| match | `stepGame`, `renderGame` | called as they are; probes are added at load time, not in the source | ride, no edit |
| arena | dirty chunk → surface tile → rings + fills | `terrainRenderer.ts`, `terrainSurfaces.ts` | ride: candidate fix |
| fire | version change → body tiles, scorch | `fireBody.ts`, `fireRenderer.ts` | ride: candidate fix |
| ice | version change → whole frost box | `iceRenderer.ts` | ride: candidate fix |
| knockout | shape version → stain groups | `knockoutRenderer.ts` | ride: candidate fix |

One candidate per PR, in the order the numbers give; the others stay untouched.

Overrun rule (skill-loop D51): a diff that touches a feature area **not** in this table stops the lap.

## Size
S — one script plus one contained renderer fix.

## Decisions
DECISIONS.md.

## Plan
1. Bench: `perf-bench.mjs` (Vite loader, probes, report), `perf-bench-scenes.mjs`, `perf-bench-stats.mjs` + node test. Gate: two runs of a scene count the same work (the bench throws otherwise); `pnpm test:classify`. **Done**
2. Fix the biggest proven cost, picture unchanged. Acceptance: `iceRenderer.test.ts` › "should draw exactly what one march over all the frozen ground draws". Gate: ice, arena, fire tests, types, lint, arch, structure. **Done**

## Measurement
`pnpm perf:bench`, one 4-core container, Node 22; per frame the cheapest of 2 runs after a warm-up, so most garbage-collection pauses are left out. Before = main `3f287f4`, after = this branch merged with it. No GPU: the cost of our code plus Pixi's triangle building, not a frame rate. Milliseconds moved by up to a fifth between sessions; counts did not.

| Two freeze rays during a fire | before | after |
|---|---|---|
| whole frame, median / p95 / worst ms | 29.3 / 40.8 / 50.2 | 7.0 / 12.9 / 27.9 |
| Ice sync, median / p95 / worst ms | 25.1 / 33.4 / 46.5 | 4.0 / 8.1 / 13.5 |
| contour cells, 600 frames | 23.6 M | 2.5 M |
| vertices, 600 frames | 6.5 M | 4.7 M |
| redraws, 600 frames | 4,610 | 10,199 (more, smaller pieces) |

The other two scenes hold little or no frost; their counts are the same or within 0.2 % and their ms differ by noise. After, whole frame:

| | median | p95 | worst | worst frame made of |
|---|---|---|---|---|
| Tree Grove, 6 fires | 8.0 | 20.2 | 89.9 | Terrain 43.2, stepGame 19.4, Fire 15.4, pixi geometry 10.1 |
| Bomb Meadow, waves 5 and 6 | 0.7 | 1.5 | 11.8 | Terrain 8.1, pixi geometry 1.3, stepGame 1.1 |

## What the numbers say about the suspects
- **Frost not tiled: proven**, fixed here.
- **Shared burn-out beat: proven, next.** Terrain tiles redrawn per frame: median 0, worst 26. That frame is the worst one of the fire scene.
- **The Fire sync is the largest steady cost** with 6 fires (5.7 ms median); about half is the body, the rest flames and scorch. Not on the list as such.
- **Goo stains, scorch, tile / chunk offset:** not separated by this run. The Knockout sync is small in all three scenes.

## Notes during development
- One graphics context is built once per process, so a scene's first run counts one redraw more: hence the warm-up run.
- "frost tiles" counts tiles looked at after a change nearby, those without ice included.
