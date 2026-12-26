# bot-soak

## Purpose

Plays many bot-versus-bot rounds without a screen and measures them: damage and knockouts per attack and per weapon pickup, orb points against knockout points, falls, scores, and trouble (thrown errors, NaN, stuck blobs). It is a tool, not part of the game or of the test suite. Bots are not people: a number here is a hint about balance, not proof.

Run it: `pnpm soak:bots` (`--rounds 10 --bots 2 --skill 0.7 --levels start-arena,slush-bowl --seed 1 --workers 4 --out report.md`). A round is played again exactly by its level, seed, bots and skill.

## Structure

| Layer    | Path                           | Purpose                                                                   |
| -------- | ------------------------------ | ------------------------------------------------------------------------- |
| Types    | `types/botSoak.types.ts`       | `RoundResult` (plain data, crosses processes), `AttackId`, `RoundProblem` |
| Services | `services/soakRound.ts`        | `playSoakRound`: a bot in every slot, `stepGame` until the round ends     |
| Services | `services/roundRecorder.ts`    | Combat events → tallies per attack and pickup                             |
| Services | `services/troubleWatch.ts`     | NaN check; blobs that try for 10 s and get nowhere                        |
| Services | `services/soakReport.ts`       | Many rounds → the markdown tables                                         |
| Tests    | `services/roundReplay.test.ts` | Short scripted rounds on four levels must end up exactly as recorded      |
| API      | `api/botSoakApi.ts`            | `playLevelText`, `soakReport`                                             |

`scripts/bot-soak.mjs` spreads the rounds over worker processes. It loads the source through Vite's SSR loader and gives Node jsdom's `DOMParser` for the level files; both are dev dependencies the repo already had.

## Dependencies

- `match` (`createGameState`, `stepGame`, `playersInPlay`), `bots`, `combat` (event types), `level`, `level-file` (`parseLevelFile`) through their `api/` files. Default tunables, never changed.
- Used only by `scripts/bot-soak.mjs`.
- Its own test plays a whole round of a 40 s match: bots think, so a 180 s one is too slow for busy CI.

## How to read the tables

- `knockouts` are lethal hits. `knocked off` are victims credited to that attack who then fell off the map or were crushed. `damage` is health really lost.
- Torch = fire someone gets credit for, also when a burning blob passes it on. `burning-ground` = fire nobody gets credit for.
- The extra chunk of a shattered ice block counts for the freeze ray, the rest for what broke it.
- A fall within the credit window after an ice block counts as knocked off by the freeze ray (crouch-and-freeze-credit D2).
- A push that deals no damage (spawn protection, a rocket jump of one's own, chill) is no hit and earns no credit, so a fall after it counts for an earlier attack or as alone.
- `stuck`: the blob hardly moves whatever it presses; look at the game. `lost`: it moves but finds no way; the bot's limit.

## Decisions

- Its own feature, started by a script, so it never joins the default suite and needs no new package (bot-brain D3).
- Two bots per round unless asked otherwise (bot-brain D7).
- Survival levels are tabled apart: they score seconds survived (bot-brain D9).
- Each round passes its seed as the match's `roundSeed`, so every survival round drops its own bombs. Rounds start at "GO!" (`opensReady` off): the ready phase is not measured.

## First measurement (2026-12-23, v0.45.0 with #170–#177)

88 rounds: 8 per built-in level, 2 bots, skill 0.7, seeds 1–8 (`pnpm soak:bots --rounds 8`). A hint, not proof. Versus levels only:

| attack          | damage | knockouts | knocked off | pickups | damage / pickup | KO + off / pickup |
| --------------- | ------ | --------- | ----------- | ------- | --------------- | ----------------- |
| headbutt        | 2609   | 581       | 106         | –       | –               | –                 |
| rocket launcher | 363    | 58        | 10          | 320     | 1.13            | 0.21              |
| homing launcher | 183    | 28        | 14          | 166     | 1.10            | 0.25              |
| freeze ray      | 78     | 0         | 0           | 308     | 0.25            | 0.00              |
| torch           | 71     | 18        | 0           | 318     | 0.22            | 0.06              |
| kart            | 3      | 0         | 0           | –       | –               | –                 |

Points: 1618 from knockouts, 444 from orbs. No thrown error, no NaN. Skill 1 beat skill 0 in 11 of 12 rounds.

What likely skews it (read from traces, not measured apart): an unarmed bot headbutts at every chance, which also blows its flames off before the torch hurts; and a bot has to walk up close for the torch and the freeze ray, which costs it most of their three seconds.

## Second measurement: bots that find their way (2026-12-24, bot-levels)

Before = the brain of the first measurement, after = with `way-finding`. Per round, 2 bots, skill 0.7, 24 rounds per level (seeds 1–12 and 101–112). `lost` and `stuck` are totals over the 24 rounds.

| level                    | damage  | weapon pickups | orb points  | falls + crushes | lost / stuck   |
| ------------------------ | ------- | -------------- | ----------- | --------------- | -------------- |
| Tree Grove               | 6 → 41  | 4.5 → 20.6     | –           | 0 → 0           | 30 / 0 → 0 / 0 |
| Bobsled Run              | 12 → 38 | 2.8 → 21.3     | 0 → 17.5    | 1.4 → 2.4       | 0 / 0 → 0 / 0  |
| Piston Works             | 32 → 37 | 6.0 → 14.7     | 4.1 → 9.7   | 1.8 → 0.3       | 0 / 0 → 0 / 0  |
| Crystal Gap (no weapons) | 17 → 42 | –              | 1.5 → 10.0  | 1.5 → 1.8       | 12 / 0 → 0 / 0 |
| Ball Playground          | 86 → 96 | 26.6 → 34.4    | –           | 0.1 → 0         | 0 / 0 → 0 / 0  |
| Beach Court              | 69 → 69 | 18.6 → 22.8    | –           | 0.1 → 0.1       | 0 / 0 → 0 / 0  |
| Bonfire Bridge           | 26 → 40 | 14.0 → 23.0    | 11.0 → 18.5 | 0.3 → 0.5       | 15 / 3 → 0 / 0 |
| Floating Garden          | 65 → 62 | 25.1 → 25.6    | 14.0 → 22.9 | 1.9 → 0.8       | 0 / 0 → 0 / 0  |
| Slush Bowl               | 52 → 49 | 24.6 → 24.8    | 26.1 → 27.9 | 0.2 → 0         | 0 / 0 → 0 / 0  |
| Start Arena              | 60 → 56 | 21.7 → 25.3    | 3.6 → 9.3   | 1.5 → 0.9       | 0 / 0 → 0 / 0  |

**The bar** (bot-levels D4), half of what the weaker of Floating Garden and Slush Bowl reaches: damage ≥ 26, weapon pickups ≥ 12 (Crystal Gap: orb points ≥ 7), falls + crushes ≤ 2, none stuck, ≤ 1 lost in 12 rounds. It was first set at skill 0.7, where Bobsled Run missed it on falls (2.4) and Crystal Gap did in the run before the last one (2.2; 1.8 in the last). A level opens to computers when it meets the bar at each skill of the lobby. 12 rounds per skill, seeds 201–212, skill 0.2 / 0.5 / 0.85:

| level        | damage       | weapon pickups     | orb points            | falls + crushes     | meets the bar    |
| ------------ | ------------ | ------------------ | --------------------- | ------------------- | ---------------- |
| Tree Grove   | 28 / 35 / 46 | 18.5 / 18.5 / 21.9 | –                     | 0 / 0 / 0           | yes              |
| Piston Works | 29 / 34 / 32 | 14.5 / 15.4 / 16.3 | 9.7 / 9.8 / 10.5      | 0.3 / 0.4 / 0.6     | yes              |
| Bobsled Run  | 31 / 31 / 40 | 15.4 / 18.0 / 19.8 | 10.4 / 12.7 / 16.5    | 1.6 / **2.5** / 1.5 | no: falls at 0.5 |
| Crystal Gap  | 33 / 45 / 45 | –                  | **6.3** / 11.3 / 13.3 | 0.9 / 0.9 / 1.9     | no: orbs at 0.2  |

**Bomb Meadow** is judged by the bombs, not by how long a fight lasts: the last blob standing wins. Hearts lost to bombs per minute alive, 24 rounds per skill (0.2 / 0.5 / 0.85): 0.9 / 0.9 / 1.1, against 1.8 / 1.6 / 1.7 for the same bots blind to bombs. With nobody attacking (6 rounds of 100 s, skill 0.5): 7 hearts in all, against 47.

These two comparisons used throwaway scripts, not `soak:bots`.

## Third measurement: the last two levels (2026-12-24, bot-gaps)

Bobsled Run and Crystal Gap against the bar above, 12 rounds per skill, seeds 701–712, set aside beforehand and not used for tuning. Before → after, per round:

| level       | skill | damage  | weapon pickups | orb points  | falls     |
| ----------- | ----- | ------- | -------------- | ----------- | --------- |
| Bobsled Run | 0.2   | 29 → 33 | 14.8 → 16.5    | 7.6 → 9.0   | 1.7 → 1.7 |
| Bobsled Run | 0.5   | 37 → 39 | 18.5 → 20.2    | 12.1 → 13.8 | 2.2 → 1.3 |
| Bobsled Run | 0.85  | 40 → 37 | 22.0 → 21.3    | 18.0 → 18.9 | 1.4 → 1.5 |
| Crystal Gap | 0.2   | 40 → 36 | –              | 8.3 → 9.6   | 0.8 → 0.6 |
| Crystal Gap | 0.5   | 38 → 37 | –              | 10.3 → 7.2  | 1.3 → 0.7 |
| Crystal Gap | 0.85  | 42 → 44 | –              | 12.7 → 10.6 | 1.8 → 1.3 |

Both meet the bar at every skill, nobody stuck or lost; Crystal Gap at 0.5 only just (7.2 orb points, at least 7). Orb points there swing by about 1 between two sets of 12 rounds.

The eight other versus levels at 0.5, same seeds: damage 34–85 (was 32–84), falls and crushes at most 1.3 (was 1.0), nobody stuck or lost. Bomb Meadow: 54 s survived (was 49).

**Easy against Normal** (0.2 against 0.5, 24 duels on each of four levels): Normal won 69 to 22 before and 60 to 29 after; the gap went from 4.9 to 3.3 points per round. Fewer falls and more orbs help a weak bot most. Skill sets how a bot reacts, aims and dodges, not how it finds its way.

## Fourth measurement: ties and the one-heart duel (2026-12-24, tie-duel)

60 rounds on Start Arena, Slush Bowl, Floating Garden and Crystal Gap, 2 bots, skill 0.7, seeds 100–114 (`pnpm soak:bots --rounds 15 --seed 100 --levels start-arena,slush-bowl,floating-garden,crystal-gap`): 6 ended level. Their duels took 4.8 s on average, 7.8 s at most, intro and spawn protection (about 3 s) included; none was a draw.

Six duels say little, so a throwaway script forced more ties on the same levels: 71 duels between two bots took 4.3 s on average, 10.3 s at most, and 13 ended in a draw, each time because the two headbutted each other in the same step; people may do that less. 43 duels between three took 5.2 s on average, 11.0 s at most, with 2 draws. None reached its 30 seconds.

**After duel-restart (2026-12-25)**, the same script on the same four levels, now restarting on a double knockout: of 44 duels between two, 7 started again; 5.1 s on average, 17.7 s at most, no draws. Of 41 between three, 2 started again; 5.5 s on average, 14.0 s at most, no draws.

## Fifth measurement: planets (2026-12-26, planet-gravity 5a)

`planet-test-level.html` (three planets, a drain), 2 bots, full 180 s rounds, 12 per skill, seeds 901–912, not used for tuning. A throwaway script, not `soak:bots`: the level is not in the lobby. Bots still aim rockets straight.

Before (bots that thought down is down the page) → after, per round:

| skill | damage  | weapon pickups | orbs   | falls alone | into the drain, pushed ones included | lost / stuck  |
| ----- | ------- | -------------- | ------ | ----------- | ------------------------------------ | ------------- |
| 0.2   | 19 → 30 | 12.8 → 22.8    | 4 → 24 | 0.3 → 0.5   | 0.9 → 0.75                           | 0 / 0 → 0 / 0 |
| 0.5   | 27 → 34 | 15.8 → 22.1    | 5 → 24 | 0.75 → 0.3  | 0.9 → 0.8                            | 0 / 1 → 0 / 0 |
| 0.85  | 26 → 36 | 15.2 → 21.3    | 3 → 28 | 0.5 → 0.6   | 0.9 → 0.75                           | 1 / 0 → 0 / 0 |

Let go 100 units from the drain, 24 times per skill, they got away 22 / 23 / 21 times (before 21 / 18 / 12).

Every bot spent at least 5 % of every round on each planet (before, some never saw one of the three). Normal (0.5) beat Easy (0.2) in 14 of 24 duels and lost 8.

**Planet Hop**, the lobby's first planet level, against the bar (planet-gravity D33), 12 rounds per skill, seeds 2101–2112: damage 25.0 / 32.3 / 38.6, weapon pickups 22.6 / 22.5 / 22.8, falls alone 0.5 / 0.5 / 0.3, nobody stuck or lost. Skill 0.2 missed the 26 damage, so 48 more rounds were fixed beforehand (seeds 2201–2248): 28.1; all 60 together 27.5, standard error 0.65. Time on the three planets, big to small: about 48 / 31 / 21 %.

**Milky Way**, with a river that carries blobs (planet-decor D16, D17), against the bar, 12 rounds per skill, seeds 3201–3212, set aside beforehand: damage 27.2 / 28.8 / 34.7 (standard error 1.4 / 1.6 / 1.8), weapon pickups 20.9 / 21.0 / 20.5, orbs about 25.6, no falls, nobody stuck, one lost at 0.5. It meets the bar at every skill, at 0.2 only just. Before bots knew the river (4 rounds, seeds 3001–3004): damage 17.5 / 23.3 / 30.8. They ride 17–19 % of the time; time on the three planets, big to small: about 41 / 28 / 30 %.
