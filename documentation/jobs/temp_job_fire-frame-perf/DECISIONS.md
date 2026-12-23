# Decisions — The burn-out batch in the simulation

Job: `temp_job_fire-frame-perf`
Updated: 2026-12-23

## Closed

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | What to fix of the burn-out batch and the Fire sync | closed | The batch's field upkeep: a ready-made window, nearest sample first, that stops when nothing better can follow | loop-plan | clear-winner: 14 of a 44 ms worst frame in one function; every part of the Fire sync peaks lower. Same results byte for byte. Lost: re-measuring each air sample once per batch instead of once per chunk (the order of the writes changes the field) |

## Open

None.
