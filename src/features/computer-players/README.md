# computer-players

## Purpose

The seats of a round that computers play: which slots, how well, and their input for each sim step. `bots` decides what one computer does; this feature keeps one memory per seat for a round and puts the answers next to the people's inputs.

## Structure

| Layer    | Path                          | Purpose                                                                                            |
| -------- | ----------------------------- | -------------------------------------------------------------------------------------------------- |
| Services | `services/computerPlayers.ts` | `ComputerSetup { slots, skill }`, `createComputerPlayers(setup, roundSeed)` → `join(view, people)` |
| API      | `api/computerPlayersApi.ts`   | `createComputerPlayers`, `ComputerPlayers`, `ComputerSetup`                                        |

## Dependencies

- `bots` through `api/botsApi.ts`. Shared: `PlayerInput`.
- Used by `match` (`useGameSession`), which passes its `GameState` as the view. Only the test here runs a real round.

## Decisions

- A computer has no input device and is not in the match's `inputSources`, so whatever listens to people never hears it (lobby-computers D9).
- Memories are fresh per round and seeded from the round, so a round plays the same way against the same people.
- It is its own feature and not part of `match`: `match/services` is at its file budget, and seating computers is a concept of its own.
