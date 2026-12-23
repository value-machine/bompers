# round-result

## Purpose

The screen between two rounds: who won, the wins so far, a solo survival time next to the best one, and the level the next round plays. The match session reports how a round ended and asks which level comes next; this feature never touches the sim.

## Structure

| Layer      | Path                         | Purpose                                                                                                                                                                                                                                 |
| ---------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Types      | `types/roundResult.types.ts` | `RoundOutcome` (what the match reports), `WinTally`, `SurvivalRecord`                                                                                                                                                                   |
| Services   | `services/winTally.ts`       | `createWinTally`, `countWin`, `winsOf`: wins by `winsKey` (a device, or a computer's place)                                                                                                                                             |
| Services   | `services/survivalBests.ts`  | `recordSurvival`: best whole seconds per level id in localStorage (`bompers.survival.bests`)                                                                                                                                            |
| Services   | `services/resultText.ts`     | The title and the best-time line                                                                                                                                                                                                        |
| Hooks      | `hooks/useRoundResult.ts`    | `useRoundResult({ levels, levelId, wins, onLevelPlayed })` → `{ view, link, play }`; `RoundResultView` is what the screen shows, `RoundResultLink` what the session drives; refs hold the choice so the session's frame sees it at once |
| Components | `components/RoundResult.tsx` | The card over the finished arena (theme tokens, like the pause menu); buttons do the same as the players' controls                                                                                                                      |
| API        | `api/roundResultApi.ts`      | Public seam for `match` (overlay, hook, link) and the page (`createWinTally`)                                                                                                                                                           |

## Dependencies

- `blob-look` (`BlobBadge`), `level` (`LevelThumbnail`, `LevelDefinition`) through their `api/` files; kit `Button`.
- Used by `match`: `GameView` mounts the overlay, `useGameSession` drives the link. `pages/GamePage.tsx` keeps the win tally, so it outlives a match and goes when the page closes. The lobby supplies the level list in `MatchSetup`.

## Decisions

- After a round: the result with the wins so far; jump plays, left / right picks another level first, back = lobby (owner, options page 2A, v0.45.0, round-flow D2).
- A draw gives nobody a win, and only rounds with two or more players count, survival included (round-flow D3, D4).
- Wins follow the input device, not the slot: rejoining on the same keys or pad keeps them, a new device starts at 0 (round-flow D5).
- A computer counts as a player: its wins show beside the people's, by its place, with its antenna; a person with only computers gets "P1 wins!", not a solo time (lobby-computers D11).
- Any player of the round steers the one shared choice (pause D1). Only fresh presses after `match.restartLockSeconds` count, without auto-repeat, so a stick or jump held from the fight does nothing (round-flow D6, D7).
- All playable levels are offered (without the people-only ones when a computer plays: the lobby leaves them out), world by world, wrapping; the lobby follows the level that was played (round-flow D8).
- The best time is per level and solo only; lobby gravity and weapons don't split it (round-flow D12).
