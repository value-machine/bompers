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
`pnpm perf:bench`, one 4-core container, Node 22, least of 2 runs per frame after a warm-up. Before = `a2e4330`. No GPU: cost of our code plus Pixi's triangle building, not a frame rate.

| Two freeze rays during a fire | before | after |
|---|---|---|
| whole frame, median / p95 / worst ms | 29.6 / 43.6 / 68.4 | 7.0 / 11.7 / 25.2 |
| Ice sync, median / p95 / worst ms | 25.6 / 37.0 / 51.6 | 3.8 / 7.6 / 10.7 |
| contour cells, 600 frames | 23.6 M | 2.5 M |
| vertices, 600 frames | 6.5 M | 4.7 M |

The fix does not touch the other two scenes (counts equal but for frost; ms differ by noise):

| | median | p95 | worst | worst frame made of |
|---|---|---|---|---|
| Tree Grove, 6 fires (after) | 7.1 | 15.2 | 63.6 | Terrain 33.7, stepGame 10.5, pixi geometry 9.4, Fire 8.8 |
| Bomb Meadow, waves 5 and 6 (after) | 0.6 | 1.2 | 9.1 | pixi geometry 3.6, Terrain 3.3 |

## What the numbers say about the suspects
- **Frost not tiled: proven**, fixed here.
- **Shared burn-out beat: proven, next.** Up to 26 terrain tiles and 100 k contour cells in one frame, a median of 0.
- **Fire body: not on the list, but the largest steady cost** (5 ms median with 6 fires).
- **Goo stains, scorch, tile / chunk offset:** not separated by this run. Knockout's sync is small in all three scenes; scorch is inside Fire's time.

## Notes during development
- One graphics context is built once per process, so a scene's first run counts one redraw more: hence the warm-up run.
- "frost tiles" counts tiles looked at after a change nearby, those without ice included.
