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
- A fall within the credit window after an ice block counts as knocked off by the freeze ray (crouch-and-freeze-credit D2).
- A push that deals no damage (a crouch that blocked it, spawn protection, a rocket jump of one's own, chill) earns no credit, so a fall after it counts for an earlier attack or as alone.
- `stuck`: the blob hardly moves whatever it presses; look at the game. `lost`: it moves but finds no way; the bot's limit.

## Decisions

- Its own feature, started by a script, so it never joins the default suite and needs no new package (bot-brain D3).
- Two bots per round unless asked otherwise (bot-brain D7).
- Survival levels are tabled apart: they score seconds survived (bot-brain D9).
- Each round passes its seed as the match's `roundSeed`, so every survival round drops its own bombs. Rounds start at "GO!" (`opensReady` off): the ready phase is not measured.

## First measurement (2026-12-23, v0.45.0 with #170–#177)

88 rounds: 8 per built-in level, 2 bots, skill 0.7, seeds 1–8 (`pnpm soak:bots --rounds 8`). A hint, not proof. Versus levels only:

| attack | damage | knockouts | knocked off | pickups | damage / pickup | KO + off / pickup |
| --- | --- | --- | --- | --- | --- | --- |
| headbutt | 2609 | 581 | 106 | – | – | – |
| rocket launcher | 363 | 58 | 10 | 320 | 1.13 | 0.21 |
| homing launcher | 183 | 28 | 14 | 166 | 1.10 | 0.25 |
| freeze ray | 78 | 0 | 0 | 308 | 0.25 | 0.00 |
| torch | 71 | 18 | 0 | 318 | 0.22 | 0.06 |
| kart | 3 | 0 | 0 | – | – | – |

Points: 1618 from knockouts, 444 from orbs. No thrown error, no NaN. Skill 1 beat skill 0 in 11 of 12 rounds.

What likely skews it (read from traces, not measured apart): an unarmed bot headbutts at every chance, which also blows its flames off before the torch hurts; and a bot has to walk up close for the torch and the freeze ray, which costs it most of their three seconds.

**Levels it plays badly**

- Tree Grove: hardly any fighting; it gets caught between trunks and branches.
- Bobsled Run: rarely reaches a crate; it does not know the roll the level is built around.
- Piston Works: about one crush by the pistons per round, few crates.
- Crystal Gap: few orbs and 1.6 falls per round over its wide gaps.
- Ball Playground: bots hung on the balls in the pit (1 stuck, 8 lost). A blob resting on a ball could not jump; since ball-standing it can, and the bot uses it: 0 stuck, 0 lost in the same 8 rounds.
- Bomb Meadow: it steps out from under bombs only a little; rounds end after about 35 s.
