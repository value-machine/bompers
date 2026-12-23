# bots

## Purpose

A computer player. `botInput(view, slot, memory)` returns the `PlayerInput` a person in that slot might give on this step, and the memory for the next step. It plays through the same input as everyone else and never touches the round. Nothing in the game uses it yet: it runs headlessly for the soak (`bot-soak`). Offering bots in the lobby is a later lap with an owner pick.

## Structure

| Layer    | Path                        | Purpose                                                                                      |
| -------- | --------------------------- | -------------------------------------------------------------------------------------------- |
| Types    | `types/bots.types.ts`       | `BotMemory` (plain values, seeded random state included), `BotProfile`, goal, move, sighting |
| Services | `services/botBrain.ts`      | `createBotMemory({ skill, seed })`, `botInput`: mood → attack → decision → dodge → buttons   |
| Services | `services/botView.ts`       | `BotView`: the slices a bot reads; own blob, rivals, line of sight                           |
| Services | `services/botProfile.ts`    | Skill 0–1 → reaction time, decision interval, aim error, lead, trigger gap, dodge chance     |
| Services | `services/botPerception.ts` | Sightings of rivals, read one reaction time late                                             |
| Services | `services/moveForecast.ts`  | Where a move would end: a coarse blob run forward over the live terrain                      |
| Services | `services/botMoves.ts`      | The moves a player could make now, each forecast and scored                                  |
| Services | `services/botGoals.ts`      | What it is after: crate, orb, health, a rival at its weapon's range                          |
| Services | `services/botWeapons.ts`    | Each weapon's distances and whether the trigger is held                                      |
| Services | `services/botAttack.ts`     | Aim and trigger; headbutt when unarmed or the rival is frozen                                |
| API      | `api/botsApi.ts`            | `botInput`, `createBotMemory`, `BotView`, `BotMemory`                                        |

## Dependencies

- Types and queries of `arena`, `player`, `combat`, `dive`, `fire`, `blob-fire`, `ice`, `bombs`, `collectibles`, `fixed-pickups` through their `api/` files. Shared: `PlayerInput`, `nextRandom`, `fallSpeed`, tunables.
- Not `match`: `GameState` fits `BotView` as it is, so match can use bots later without an import cycle. Only the test runs a real round.
- Used by `bot-soak`.

## Decisions

- A bot returns the shared `PlayerInput`; there is no separate bot input. The director's `BotInput` is a partial for its scripts and stays there (bot-brain D1).
- It reads slices, not match's `GameState` (bot-brain D2).
- Local rules, no pathfinder: a move that ends off the map loses to any that does not, so edges and blown-out holes need no rule of their own (bot-brain D4).
- Skill is one number, 0–1 (bot-brain D5).
- Rivals are seen late; its own blob, the ground, crates, orbs and rockets' positions are read fresh, and a rocket counts only once it has flown for a reaction time (bot-brain D6).
- It never holds respawn, so the soak sees stuck states instead of having them cleaned up (bot-brain D8).
- It jumps whenever a person could: on the ground and while jump grace runs, so also off a ball or kart it rests on (ball-standing).

## Known limits

- It knows nothing about moving parts' motion, balls or karts: pistons crush it, and it learns of a ball or kart only by running into it. It never drives.
- Without a pathfinder it gives up on a pickup it gets no closer to for 1.6 s and wanders for a moment. See the levels it plays badly in `src/features/bot-soak/README.md`.
- It never crouches, though a crouch takes no damage from a one-chunk hit, and never rocket-jumps.
- For a lobby lap: `isRestartPress` (match) accepts a jump from any slot, so a jumping bot would restart a finished round.
