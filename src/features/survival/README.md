# survival

## Purpose

The survival round rule (`data-mode="survival"`, bomb-survival-level): every player has `match.survival.lives` lives, each elimination costs one, a player whose lives are spent is out for the rest of the round, the score is the seconds survived, and the round ends when at most one player is left standing. The falling bombs that drive the round are the `bombs` feature; match wires both in.

## Structure

| Layer    | Path                        | Purpose                                                                                                                                                                                                                |
| -------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Types    | `types/survival.types.ts`   | `SurvivalState`: lives left and survived seconds by slot, the slots that are out, the last combat event `seq` counted                                                                                                  |
| Services | `services/survivalRound.ts` | `createSurvivalState`, `spendLives` (from combat's `playerEliminated` events, by `seq`), `canRespawn`, `joinSurvivor`, `countSurvived`, `survivedScores` (whole seconds, display), `isLastStanding`, `survivalWinners`, `standingLives` (lives left between the standing players; the survival music reads it) |
| API      | `api/survivalApi.ts`        | The seam `match` uses                                                                                                                                                                                                  |

## Dependencies

- `combat` (`CombatEvent`, types only) through its `api/` file.
- Used by `match` (rules step: lives, the respawn gate, the round end and the HUD).

## Decisions

- Competitive, per-player lives; last blob standing wins; ranked by seconds survived (owner, v0.45.0, bomb-survival-level D2, D4).
- 3 lives, each a full health bar (bomb-survival-level D10).
- Every elimination costs a life, the respawn button (`self`) and a crush included: a free self-respawn would be an escape with spawn protection (bomb-survival-level D13).
- A late joiner gets the fewest lives any standing player has (bomb-survival-level D14).
- Winners are the slots still standing; fractional seconds rank, so only players who go out in the same step draw (bomb-survival-level A2). Kills and orbs don't score here; a bomb blast has no owner, so it gives no kill credit.
