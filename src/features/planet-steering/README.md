# planet-steering

## Purpose

What left and right mean on a round planet (owner, planet-gravity D1): one setting for everybody, and the translation the match puts between the players' sticks and the sim. "Along the ground" (default): right is always clockwise. "By the screen": right is the screen's right where a run starts or changes direction, kept while the stick is held.

## Structure

| Layer    | Path                            | Purpose                                                                                                                  |
| -------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Types    | `types/planetSteering.types.ts` | `PlanetSteering` = `ground` \| `screen`                                                                                  |
| Services | `services/steeringSetting.ts`   | `getSteeringSetting()` → `{ current, toggle, subscribe }`, kept in localStorage; the menu row's name and values          |
| Services | `services/screenSteering.ts`    | `createScreenSteering().steer(setting, inputs, { bodies, seconds })`: pure but for the held runs per slot; one per round |
| Hooks    | `hooks/usePlanetSteering.ts`    | The setting for the menus                                                                                                |
| API      | `api/planetSteeringApi.ts`      | Public seam                                                                                                              |

## Dependencies

- Shared input and local-down types only.
- Consumed by `lobby` and `pause` (the "Planet controls" row) and `match` (`useGameSession` translates the people's inputs each frame).

## Decisions

- The sim always gets left / right as the blob's own (right = clockwise), so it needs no setting, and recorded rounds and computer players are untouched.
- Only `moveX` is translated; aim stays a screen direction in both.
- A wobble keeps the run: a stick let go, or less than half way to the other side, for under 0.08 s. A firm turn (every key press is one) reads the screen at once. In the air the held run keeps its way round while down turns, so a jump to the next planet never reverses a player.
- A new run also starts after a respawn, a new round, or switching the setting. On the exact side of a planet, where neither way is right on the screen, a run goes along the ground.
- The setting changes nothing on levels without planets: everybody stands upright there. The menus say "Only on round planets" and always show the row, like their other options.
