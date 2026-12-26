# drain

## Purpose

How a drain in space looks (planet-gravity D5): a hole between planets with its own pull that swallows whoever comes too close. Render only. The look is the owner's "Dark star" (D32): a small black ball that stardust streams into; a swallowed blob shrinks to a dot and the star flashes in its colour.

## Structure

| Layer    | Path                        | Purpose                                                                                 |
| -------- | --------------------------- | --------------------------------------------------------------------------------------- |
| Services | `services/drainRenderer.ts` | `createDrainView`, `syncDrainView`, `DRAIN_LOOK` (sizes for a hole of 30; others scale) |
| API      | `api/drainApi.ts`           | Public seam for the match renderer                                                      |

## Dependencies

- `combat` events (`playerEliminated`, cause `out-of-bounds`, close to a drain) for the swallow. Events are kept for 1 s, longer than the swallow lasts (0.72 s).
- The pull and what is gone live in `src/shared/utils/localDown.ts` (`downAt`, `isInDrain`); every system that moves something asks `isInDrain` itself.

## Decisions

- A blob down a drain is out like one that fell out of the arena: same cause, same credit to its last attacker, same sound, no goo (orchestrator, lap 4).
- Reduced motion holds the glow and the stardust still and halves the flash.
- Balls, crates and loose pieces vanish without the flash: no event tells of them.
