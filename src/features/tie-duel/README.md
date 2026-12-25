# tie-duel

## Purpose

The one-heart duel that decides a versus round tied at 0:00: who is still in it, when it is decided and who won. The match owns everything around it (clock, hearts, spawns, drawing).

## Structure

| Layer    | Path                     | Purpose                                                                                                   |
| -------- | ------------------------ | --------------------------------------------------------------------------------------------------------- |
| Types    | `types/tieDuel.types.ts` | `TieDuelState`: the tied slots, when it was called, its bouts, the last combat event before this bout, who went out when      |
| Services | `services/tieDuel.ts`    | `createTieDuel`, `startNextBout`, `noteDuelOuts` (from combat's `playerEliminated` events), `isInDuel`, `isDuelDecided`, `duelWinners` |
| API      | `api/tieDuelApi.ts`      | The seam `match` uses                                                                                     |

## Dependencies

- `combat` (`CombatEvent`, types only) through its `api/` file.
- Used by `match` (`round.duel`: rules, HUD, crown, music).

## Decisions

- Only the tied blobs play on, one heart each; the last one standing wins (owner, tie-duel D1).
- Any knockout, a fall, a crush and the respawn button count as out (tie-duel D2).
- The last ones going out in the same step fight another bout, just them (owner, 2026-12-25, duel-restart D1): `startNextBout` on the same state, and the match sends them in as at the first start.
- 30 seconds for the whole duel (`match.tieDuel.seconds`), restarts included; time up is a draw, and so is going out together with no time left for the intro and the spawn protection (duel-restart D2, D3). A draw gives nobody a win (round-flow D3).
