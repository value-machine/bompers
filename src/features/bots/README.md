# bots

## Purpose

A computer player. `botInput(view, slot, memory)` returns the `PlayerInput` a person in that slot might give on this step, and the memory for the next step. It plays through the same input as everyone else and never touches the round. The match plays the lobby's computers with it (lobby-computers), and the soak runs it headlessly (`bot-soak`).

## Structure

| Layer    | Path                        | Purpose                                                                                  |
| -------- | --------------------------- | ---------------------------------------------------------------------------------------- |
| Types    | `types/bots.types.ts`       | `BotProfile`, goal, move, sighting                                                       |
| Services | `services/botBrain.ts`      | `botInput`: mood → attack → decision → dodge → buttons                                   |
| Services | `services/botMemory.ts`     | `createBotMemory`, `BotMemory`: plain values a bot remembers between two steps           |
| Services | `services/botView.ts`       | `BotView`: the slices a bot reads; own blob, rivals, line of sight                       |
| Services | `services/botProfile.ts`    | Skill 0–1 → reaction time, decision interval, aim error, lead, trigger gap, dodge chance |
| Services | `services/botPerception.ts` | Sightings of rivals, read one reaction time late                                         |
| Services | `services/botMoves.ts`      | The moves a player could make now, each forecast and scored by the way left after it     |
| Services | `services/botGoals.ts`      | What it is after: crate, orb, health, a rival at its weapon's range                      |
| Services | `services/botWeapons.ts`    | Each weapon's distances and whether the trigger is held                                  |
| Services | `services/botAttack.ts`     | Aim and trigger; headbutt when unarmed or the rival is frozen                            |
| API      | `api/botsApi.ts`            | `botInput`, `createBotMemory`, `BotView`, `BotMemory`                                    |

## Dependencies

- Types and queries of `arena`, `player`, `combat`, `dive`, `fire`, `blob-fire`, `ice`, `bombs`, `collectibles`, `fixed-pickups` through their `api/` files. Shared: `PlayerInput`, `nextRandom`, `fallSpeed`, tunables.
- Not `match`: `GameState` fits `BotView` as it is, so match uses bots (through `computer-players`) without an import cycle. In this feature only the test runs a real round.
- `way-finding`: where a move ends, and the way to a goal.
- Used by `computer-players` and `bot-soak`.

## Decisions

- A bot returns the shared `PlayerInput`; there is no separate bot input. The director's `BotInput` is a partial for its scripts and stays there (bot-brain D1).
- It reads slices, not match's `GameState` (bot-brain D2).
- It picks the move that leaves the shortest way to its goal, over `way-finding`'s route map (bot-levels D1, replaces bot-brain D4 "no pathfinder"). A move that ends off the map loses to any that does not, so edges and blown-out holes need no rule of their own.
- It has seen the moving parts go round: it knows where they will be, and leaves a place where one would crush it.
- On slippery ground standing about costs it more than starting to walk, and it keeps to the side it chose: a start gains so little there that two bots once stood facing each other for good.
- A headbutt goes where the game sends it, not where it is aimed: near a rival the aim help bends it. The forecasts use that bent direction (bot-gaps D1).
- It lets go of jump once a headbutt is under way: held, it would roll on past its landing.
- It gets out from under a falling bomb: a move that ends where one is about to go off costs it. It fights on a survival round as on any other: the last blob standing wins (bot-levels D3).
- It weighs its moves over four sim steps, an equal count in each, from where it will be when it has chosen. On the ground bots take turns, so two never think in the same step; in the air they do not wait (bot-levels D5).
- Skill is one number, 0–1 (bot-brain D5).
- Rivals are seen late; its own blob, the ground, crates, orbs and rockets' positions are read fresh, and a rocket counts only once it has flown for a reaction time (bot-brain D6).
- It never holds respawn, so the soak sees stuck states instead of having them cleaned up (bot-brain D8).
- It jumps whenever a person could: on the ground and while jump grace runs, so also off a ball or kart it rests on (ball-standing).
- Around planets it is the same brain (planet-gravity D28): distances to a rival are measured round the ground, as far as the two can still see each other, and where a crate or bomb lands follows the pull. It weighs its moves over six steps instead of four, from the step after it chose where to go.

## Known limits

- On planets it aims rockets straight, while they bend. Aiming along the bend was built and measured, and made no difference in rounds (planet-gravity D31).
- In a stream a bot weighs riding on against every way out; it goes after a crate that floats by, as a rider is faster (planet-decor D16).
- It learns of a ball or kart only by running into it: a run that moved it less than 4 units since the last decision is blocked, and it jumps over, also off a ball it rests on. It never drives, and never rolls on purpose.
- A pickup it gets no closer to for 1.6 s (longer where moving parts go round) it gives up on, and wanders for a moment.
- It never crouches, though a crouch takes no damage from a one-chunk hit, and never rocket-jumps.
- An orb is worth walking to at its `rest` point, where it will stop.
