# Decisions — Terrain tiles on the burn-out beat

Job: `temp_job_terrain-tile-perf`
Updated: 2026-12-23

## Closed

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | Tiles redrawn without need | closed | The grid keeps, per dirty chunk, the box of its changed samples | loop-plan | clear-winner: 43 % of redrawn tiles read no changed sample. Lost: shifting the tiles to start at sample 0 (every tile would then read into chunks on both sides instead of one) |
| D2 | Cost of one march | closed | Read each sample's field value once per march; build corner points only where the edge runs | loop-plan | clear-winner: the same numbers from a quarter of the reads. Lost: spreading a batch's tiles over several frames (burnt ground would vanish piece by piece: a look change, owner's choice) |

## Open

None.
