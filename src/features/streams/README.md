# streams

## Purpose

Rivers through the air (planet-decor D8): reading one from a level file (`data-role="stream"`, LEVEL_FORMAT § 14) and drawing it.

What a stream does to bodies is not here: `streamAt` and `flowOf` (`src/shared/utils/streams.ts`) are the one answer, asked by the blob (`shared/utils/streamRide.ts`), drops (`shared/utils/dropMotion.ts`) and balls (`physics-objects`).

## Structure

| Layer    | Path                         | Purpose                                                                                      |
| -------- | ---------------------------- | -------------------------------------------------------------------------------------------- |
| Services | `services/streamPath.ts`     | The `d` of an SVG path → points on its curve, without a DOM                                  |
| Services | `services/placeStream.ts`    | One level-file element → a `Stream`, with notes for the import report (`STREAM_LIMITS`)      |
| Services | `services/streamRenderer.ts` | The layer: a ribbon drawn once, foam with arrows that runs along it, drops on getting in/out |
| API      | `api/streamsApi.ts`          | Data seam without Pixi, for `level-file` and `level-kit`                                     |
| API      | `api/streamsViewApi.ts`      | Renderer seam, for `match`                                                                   |

## Dependencies

- Shared only: palette and swatches, the juice windows, `src/shared/types/stream.types.ts`.
- Used by `level-file` (importer), `level-kit` (prompt) and `match` (layer).

## Decisions

- The foam moves at the flow's own speed, and every bit carries an arrow: the way it goes can be read from far off, and with reduced motion, when it stands still.
- The layer lies behind crates and blobs, and its rim is a tone of its own colour, not ink, so a blob in it stands out.
- The path reader is written by hand: the few curves did not justify a new package.
