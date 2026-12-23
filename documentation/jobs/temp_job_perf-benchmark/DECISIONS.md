# Decisions — Four-player frame-cost benchmark

Job: `temp_job_perf-benchmark`
Updated: 2026-12-23

## Closed

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | Which cost to fix first | closed | Frost, drawn in the terrain's surface tiles | loop-plan | clear-winner: 25 of a 29 ms median frame with two freeze rays. Lost: spreading the burn-out beat (a hitch, not every frame; next lap) |
| D2 | Third tiled layer over the terrain | closed | Fire's tile bookkeeping moved to the arena as `overlayTiles` / `redrawStaleTiles`; fire and frost use it | loop-plan | clear-winner: code-style F2 forbids a third copy |
| D3 | How to time each view sync | closed | The bench adds its probes while Vite loads the modules | loop-plan | clear-winner: no measuring code in the game. Lost: a timer argument through `renderGame` |
| D4 | Where the bench lives | closed | `scripts/`, run by `pnpm perf:bench` | loop-plan | clear-winner: outside the default suite with no protected config change. Lost: a Vitest file with a new config |
| D5 | How runs are combined | closed | Per frame the cheapest of 2 runs, whole, after a warm-up; a difference in counts is an error | loop-build | agent-pick: filters machine noise, and most GC pauses with it. Lost: least time per part (adds up to a frame no run had) |

## Open

None.
