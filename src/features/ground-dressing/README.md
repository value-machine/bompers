# ground-dressing

## Purpose

Looks lying on a level's ground (planet-decor D1): icing, sprinkles, chocolate chips, seeds, leaves, and faces that watch the blobs. Placed by a level file (`data-role="dressing"`, LEVEL_FORMAT § 13). Render only: nobody collides with it and the simulation never reads it.

## Structure

| Layer    | Path                           | Purpose                                                                                                   |
| -------- | ------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Services | `services/dressingSurface.ts`  | Ground as "so far along, so deep": the rim of a circle (or an arc of it), the top of a box                |
| Services | `services/dressingPatterns.ts` | The patterns; each lays many small `DressingPiece`s, pure for a seed                                      |
| Services | `services/placeDressing.ts`    | One level-file element → pieces or a face, with notes; `exportDressingCatalog` for the kit and the prompt |
| Services | `services/groundFace.ts`       | Drawing a face: eyes on the nearest blob, blinks, a wince after a blast (`FACE_LOOK`)                     |
| Services | `services/dressingRenderer.ts` | The layer: pieces in patches of 256 units, a patch redrawn only when it lost some; faces every frame      |
| API      | `api/groundDressingApi.ts`     | Data seam without Pixi, for `level-file` and `level-kit`                                                  |
| API      | `api/groundDressingViewApi.ts` | Renderer seam, for `match`                                                                                |

Types shared with `level` and `level-objects`: `src/shared/types/dressing.types.ts`.

## Dependencies

- `arena` (`isSolidAt`, `shapeVersion`) and `combat` event types through their `api/`; shared palette and seeded random.
- Used by `level-file` (importer), `level-kit` (catalog, prompt) and `match` (layer right above the terrain).

## Decisions

- D1: many small pieces with anchor points instead of one picture with a mask: a crater takes only the pieces it dug the ground away from, and an untouched level costs nothing per frame.
- D2: planets have faces. They belong on an unbreakable core, so no blast ends them.
- A new pattern is one entry in `DRESSING_PATTERNS`, then `pnpm level-kit:sync`. IDs are never renamed once shipped.

## Known limits

- Nothing on moving parts: a pattern stays where it was laid.
- Fire and frost are drawn over it; a burnt piece goes with its ground.
