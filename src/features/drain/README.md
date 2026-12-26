# drain

## Purpose

How a drain in space looks (planet-gravity D5): a hole between planets with its own pull that swallows whoever comes too close. Render only. The look is a plain placeholder until the owner picks one.

## Structure

| Layer    | Path                        | Purpose                                                                                                          |
| -------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Services | `services/drainRenderer.ts` | `createDrainView`, `syncDrainView`: hole, rim, rings closing in, and a ring in the colour of a blob it swallowed |
| API      | `api/drainApi.ts`           | Public seam for the match renderer                                                                               |

## Dependencies

- `combat` events (`playerEliminated`, cause `out-of-bounds`, close to a drain) for the swallow ring.
- The pull and what is gone live in `src/shared/utils/localDown.ts` (`downAt`, `isInDrain`); every system that moves something asks `isInDrain` itself.

## Decisions

- A blob down a drain is out like one that fell out of the arena: same cause, same credit to its last attacker, same sound, no goo (orchestrator, lap 4).
- Reduced motion holds the rings still.
