# planet-steering

## Purpose

What the move stick means on a round planet: one setting for everybody, and the translation the match puts between the players' devices and the sim. "Where you push" (default; owner, planet-stick-steering D1): the stick, or the direction keys together, is a direction on the screen, whichever way the blob is turned. "Along the ground": right is always clockwise, and the up key jumps.

## Structure

| Layer    | Path                            | Purpose                                                                                                                                                          |
| -------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Types    | `types/planetSteering.types.ts` | `PlanetSteering` = `stick` \| `ground`                                                                                                                           |
| Services | `services/steeringSetting.ts`   | `getSteeringSetting()` → `{ current, toggle, subscribe }`, kept in localStorage; the menu row's name, values and note                                            |
| Services | `services/stickSteering.ts`     | `createStickSteering().steer(setting, inputs, { bodies, isRound })`: pure but for the held push and keys per slot; one per round. `resume(inputs)` after a pause |
| Services | `services/keyPresses.ts`        | `readKeys()`: a keyboard's direction keys as a stick, which fresh press jumps, and what may crouch                                                               |
| Hooks    | `hooks/usePlanetSteering.ts`    | The setting for the menus                                                                                                                                        |
| API      | `api/planetSteeringApi.ts`      | Public seam                                                                                                                                                      |

## Dependencies

- Shared input and local-down types only.
- Consumed by `lobby` and `pause` (the "Planet controls" row) and `match` (`useGameSession` translates the people's inputs before every sim step).

## Decisions

- **On the ground** the blob runs the shorter way round to where the stick points, as fast as the stick is pushed, and stands there. It stops within 8° of that place and sets off again past 16°, so it never trembles.
- **Crouch** is a push within 40° of the way to the planet (50° to leave). The push must have begun toward the planet: a stick held through a flight does not crouch on landing, the blob runs on. Letting go, or turning the stick by 35°, begins a new push.
- **A crouch roll** starts when the stick is 25° or more off the way down, and lasts until the blob is where the stick points.
- **In the air** the stick steers to its own side, whichever way the blob turns. Toward the planet it falls a third faster (`player.fallFaster`); away from it does nothing, so nobody can hover.
- **In a stream** it swims to the side it is pushed; a new push toward the planet drops it out.
- The sim still gets a body's own left / right and `crouch`, plus `moveY` for toward / away, so it needs no setting, and recorded rounds and computer players are untouched. An input with neither `stick` nor `keys` (a computer) is not translated.
- Read before every sim step, not once a frame: a body turns on the way.
- On levels without planets nothing is translated. An old stored "screen" reads as the default.

### Keyboards (planet-keyboard-steering)

- The direction keys held together are one push of the stick, eight ways, and follow the rules above.
- **Jump:** a fresh press of a key within 50° of the way away from the planet. Over 45°, so half way between two keys a fresh press of either jumps, while a key that is held runs on. A held key never starts a jump. Space jumps on every side.
- **How long a jump is held** (jump height, a roll out of a headbutt): until the key that jumped is let go, whichever way it points by then.
- **Headbutt by a second press:** in the air the same key does it, the one away from the planet at that moment (or Space). It goes where the keys point, as on flat ground.
- **Two keys almost together** are one jump: in the air no other key counts while the one that jumped is down and still within 65° of away.
- **Crouch:** a key pressed within 55° of the way to the planet may crouch, in the zones above; letting another key go is not a new push. One key alone only crouches; with a second key to the side it rolls.
- **In a stream** the held keys swim; a fresh press away jumps out and one toward the planet drops out.
- Keys that are down when a round starts, the setting is switched or a menu closes start nothing until they are pressed again.
