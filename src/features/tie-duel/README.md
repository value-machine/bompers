# tie-duel

## Purpose

The one-heart duel that decides a versus round tied at 0:00: who is still in it, when it is decided and who won. The match owns everything around it (clock, hearts, spawns, drawing).

## Structure

| Layer    | Path                     | Purpose                                                                                                   |
| -------- | ------------------------ | --------------------------------------------------------------------------------------------------------- |
| Types    | `types/tieDuel.types.ts` | `TieDuelState`: the tied slots, when it was called, the last combat event before it, who went out when      |
| Services | `services/tieDuel.ts`    | `createTieDuel`, `noteDuelOuts` (from combat's `playerEliminated` events), `isInDuel`, `isDuelDecided`, `duelWinners` |
| API      | `api/tieDuelApi.ts`      | The seam `match` uses                                                                                     |

## Dependencies

- `combat` (`CombatEvent`, types only) through its `api/` file.
- Used by `match` (`round.duel`: rules, HUD, crown, music).

## Decisions

- Only the tied blobs play on, one heart each; the last one standing wins (owner, tie-duel D1).
- Any knockout, a fall, a crush and the respawn button count as out (tie-duel D2).
- The last ones going out in the same step, or 30 seconds without a winner (`match.tieDuel.seconds`), is a draw (tie-duel D3); a draw gives nobody a win (round-flow D3).
