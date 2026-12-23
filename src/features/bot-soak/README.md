# bot-soak

## Purpose

Plays many bot-versus-bot rounds without a screen and measures them: damage and knockouts per attack and per weapon pickup, orb points against knockout points, falls, scores, and trouble (thrown errors, NaN, stuck blobs). It is a tool, not part of the game or of the test suite. Bots are not people: a number here is a hint about balance, not proof.

Run it: `pnpm soak:bots` (`--rounds 10 --bots 2 --skill 0.7 --levels start-arena,slush-bowl --seed 1 --workers 4 --out report.md`). A round is played again exactly by its level, seed, bots and skill.

## Structure

| Layer    | Path                        | Purpose                                                                   |
| -------- | --------------------------- | ------------------------------------------------------------------------- |
| Types    | `types/botSoak.types.ts`    | `RoundResult` (plain data, crosses processes), `AttackId`, `RoundProblem` |
| Services | `services/soakRound.ts`     | `playSoakRound`: a bot in every slot, `stepGame` until the round ends     |
| Services | `services/roundRecorder.ts` | Combat events → tallies per attack and pickup                             |
| Services | `services/troubleWatch.ts`  | NaN check; blobs that try for 10 s and get nowhere                        |
| Services | `services/soakReport.ts`    | Many rounds → the markdown tables                                         |
| API      | `api/botSoakApi.ts`         | `playLevelText`, `soakReport`                                             |

`scripts/bot-soak.mjs` spreads the rounds over worker processes. It loads the source through Vite's SSR loader and gives Node jsdom's `DOMParser` for the level files; both are dev dependencies the repo already had.

## Dependencies

- `match` (`createGameState`, `stepGame`, `playersInPlay`), `bots`, `combat` (event types), `level`, `level-file` (`parseLevelFile`) through their `api/` files. Default tunables, never changed.
- Used only by `scripts/bot-soak.mjs`.

## How to read the tables

- `knockouts` are lethal hits. `knocked off` are victims credited to that attack who then fell off the map or were crushed. `damage` is health really lost.
- Torch = fire someone gets credit for, also when a burning blob passes it on. `burning-ground` = fire nobody gets credit for.
- The extra chunk of a shattered ice block counts for the freeze ray, the rest for what broke it.
- A push that deals no damage (spawn protection, a rocket jump of one's own, chill) leaves no event, so a fall after it counts for an earlier attack or as alone.
- `stuck`: the blob hardly moves whatever it presses; look at the game. `lost`: it moves but finds no way; the bot's limit.

## Decisions

- Its own feature, started by a script, so it never joins the default suite and needs no new package (bot-brain D3).
- Two bots per round unless asked otherwise (bot-brain D7).
- Survival levels are tabled apart: they score seconds survived (bot-brain D9).
