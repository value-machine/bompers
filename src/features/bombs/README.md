# bombs

## Purpose

Falling bombs of the survival round (bomb-survival-level): in waves, bombs drop from above the level bounds, fall toward the down of the place they are at (`fallStep`; around planets, onto one) and go off when they touch terrain or a blob. This feature only moves them and reports detonations; the match turns each detonation into combat's blast (`explode`, no owner, source `bomb`), so craters, pushes, hits and the explosion juice are the rocket's. The lives and the round end are the `survival` feature.

## Structure

| Layer    | Path                        | Purpose                                                                                                                                                                               |
| -------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Types    | `types/bombs.types.ts`      | `Bomb`, `BombWave`, `BombsState` (list, drop timer, generator state, wave, detonation count), `Detonation` (point + `kind`, the slot for later bomb kinds)                            |
| Services | `services/bombsSim.ts`      | `createBombsState(seed)`, `bombWave(seconds, tunables)`, `dropIntervalFor(waveNumber, tunables)`, `stepBombs({ bombs, bounds, killZone, terrain, players, tunables, timeSeconds, dt })` → detonations |
| Services | `services/bombsRenderer.ts` | The candy bomb (ink outline, gloss, fuse spark) and the dashed landing ring that shrinks onto the landing spot                                                                        |
| API      | `api/bombsApi.ts`           | The seam `match` uses                                                                                                                                                                 |

## Dependencies

- `arena` (`rectHitsSolid`, `surfaceBelow`), `collectibles` (`firstToucher`, the one touch test drops share), `player` (`PlayerState`) through their `api/` files; the touch box is `squareAround` (`@/shared/utils/shapeGeometry`).
- Shared: `gameTunables` (`bombs`, `world`), `dropMotion` (`fallStep`, `tickDropTimer`), `seededRandom` (`nextRandom`), `gamePalette` (`bomb`), `outlineWidth`, `displaySync`.
- Used by `match` (sim step 3i `stepBombBlasts`, render layer above the crates and under the players).

## Decisions

- One plain bomb in the first survival lap, a rocket-sized blast (power 50); fire, frost and cluster bombs reuse the torch and freeze-ray effects in a later lap through `Detonation.kind` (owner, v0.45.0, bomb-survival-level D5).
- Crouching does not help against a bomb from the sky: its blast is marked `ignoresCrouch`, else crouching on solid ground would outlast every wave (owner, crouch-and-freeze-credit D1).
- Waves: every 30 s a wave starts with a "Wave N!" banner, 3 s of calm follow; each wave drops faster down to one bomb every 0.35 s (owner pick 2A, bomb-survival-level D6, D9).
- Bombs appear above the level bounds' top across its width, at x positions from a seeded generator kept as a plain number (`nextRandom`), seeded by the level id and the round seed: every round in the game drops them elsewhere, and the sim stays deterministic for a given seed (bomb-survival-level D11, fair-credit-respawns D6).
- They go off on terrain and on blobs in play (a spawn-protected blob too: the blast pushes, `applyHit` spares it), not on physics objects; at most `maxDetonationsPerStep` per step (crater cost).
- Look: candy bomb + dashed landing ring (owner pick 1A, bomb-survival-level D9). Falling is silent, like a point orb; the whistle waits for a sounds options page (bomb-survival-level D12).
- A bomb that reaches a drain is gone without a blast (planet-gravity D5).
- A bomb falls straight through a stream (`sinks`): one afloat would never go off and hold up the rain (planet-decor D9).
