# worlds

## Purpose

The worlds of Bomper Isles: groups of levels the lobby switches between. Owner rule (world-switcher Q2, 2026-12-03): **themes = worlds** — a level's backdrop theme (`data-theme`) decides its world. A world is its own entity, keyed by its theme, so it can carry more later (for example minigames per world). Data only.

## Structure

| Layer    | Path                        | Purpose                                                                                                           |
| -------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Types    | `types/world.types.ts`      | `World` (id = theme id, label, menu colour), `WorldGroup<T>`                                                      |
| Services | `services/worldRegistry.ts` | `WORLDS` (one per theme, theme-registry order), `worldOfTheme` (theme fallback), `groupByWorld` (no empty worlds) |
| API      | `api/worldsApi.ts`          | Public seam                                                                                                       |

## Dependencies

- `backdrop-themes` (registry export, `resolveBackdropTheme`) through its api.
- Consumed by `lobby` (World row, level strip filter).

## Decisions

Lap record: `documentation/jobs/temp_job_world-switcher/BRIEF.md`.

- D1: the registry is derived from the theme registry: label and colour (sky top) come from the theme, order is the theme order. A new theme is a new world without another line.
- D2: no or an unknown theme falls back like the backdrop does (`meadow`), so untagged and imported levels land in the Sunny meadow world.
- No `data-world` attribute (owner Q2): grouping never needs anything beyond `data-theme`.
