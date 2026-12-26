# turned-terrain

## Purpose

Terrain as a body with its own "down" sees it (planet-gravity): the same questions the arena answers (does a circle fit, where does it settle, what is under these feet), asked in a frame turned so that the body's down is +y. The samples are not copied; each question is asked at the turned-back place, the way a moving part's field is read.

## Structure

| Layer    | Path                        | Purpose                                                                                                                                                                                   |
| -------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Services | `services/turnedTerrain.ts` | `turnTerrain(grid, { pivot, down })`, the questions on a `Ground` (plain or turned): `circleHits`, `normalAt`, `settle`, `rectHits`, `gripBelow`, `topBelow`; `hasGroundAlong` for spawns; `gapBelow` (how far the ground is along a point's down) for contact shadows and the bombs' rings |
| API      | `api/turnedTerrainApi.ts`   | Public seam                                                                                                                                                                               |

## Dependencies

- `arena` (field and grid queries), `src/shared/utils/localDown.ts` (`toBody`, `fromBody`).
- Consumed by `player` (`inBodyFrame`), `match` (spawns), `collectibles` (crates) and the shadows of `collectibles`, `combat`, `physics-objects` and `bombs`.

## Decisions

- A plain `TerrainGrid` goes straight to the arena's own query, so a level without gravity sources pays one property check per question (planet-gravity).
- A turned rect is read at points half a sample apart on the distance field, like a moving part; a plain one keeps reading whole cells.
- One reading of the distance field at the middle of a box, less one sample, says how far around there is surely no ground (`clearAround`): a box inside it is free, and the scan for ground skips the strips inside it. `turnedTerrain.test.ts` compares both with reading every point, on a planet with a crater and a moving part (planet-gravity D23).
- `hasGroundAlong` stops at a drain: ground behind one is no ground to come down on.
