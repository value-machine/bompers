# planet-steering

## Purpose

What the move stick means on a round planet: one setting for everybody, and the translation the match puts between the players' controllers and the sim. "Where you push" (default; owner, planet-stick-steering D1): the stick is a direction on the screen, whichever way the blob is turned. "Along the ground": right is always clockwise. Keyboards go along the ground in both until the owner decides (D8).

## Structure

| Layer    | Path                            | Purpose                                                                                                                 |
| -------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Types    | `types/planetSteering.types.ts` | `PlanetSteering` = `stick` \| `ground`                                                                                  |
| Services | `services/steeringSetting.ts`   | `getSteeringSetting()` → `{ current, toggle, subscribe }`, kept in localStorage; the menu row's name, values and note   |
| Services | `services/stickSteering.ts`     | `createStickSteering().steer(setting, inputs, { bodies, isRound })`: pure but for the held push per slot; one per round |
| Hooks    | `hooks/usePlanetSteering.ts`    | The setting for the menus                                                                                               |
| API      | `api/planetSteeringApi.ts`      | Public seam                                                                                                             |

## Dependencies

- Shared input and local-down types only.
- Consumed by `lobby` and `pause` (the "Planet controls" row) and `match` (`useGameSession` translates the people's inputs before every sim step).

## Decisions

- **On the ground** the blob runs the shorter way round to where the stick points, as fast as the stick is pushed, and stands there. It stops within 8° of that place and sets off again past 16°, so it never trembles.
- **Crouch** is a push within 40° of the way to the planet (50° to leave). The push must have begun toward the planet: a stick held through a flight does not crouch on landing, the blob runs on. Letting go, or turning the stick by 35°, begins a new push.
- **A crouch roll** starts when the stick is 25° or more off the way down, and lasts until the blob is where the stick points.
- **In the air** the stick steers to its own side, whichever way the blob turns. Toward the planet it falls a third faster (`player.fallFaster`); away from it does nothing, so nobody can hover.
- **In a stream** it swims to the side it is pushed; a new push toward the planet drops it out.
- The sim still gets a body's own left / right and `crouch`, plus `moveY` for toward / away, so it needs no setting, and recorded rounds and computer players are untouched. A device without a stick (`PlayerInput.stick` left out) is not translated.
- Read before every sim step, not once a frame: a body turns on the way.
- On levels without planets nothing is translated. An old stored "screen" reads as the default.
