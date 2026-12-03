# Brief: world switcher in the lobby

Size: S. Branch `claude/world-switcher` (Model C).

## Problem
The lobby lists every level in one strip. The owner groups levels into worlds ("Bomper Isles") and wants the lobby to switch between them.

## Owner picks (Stop 1, via orchestrator, 2026-12-03)
- Q1 **A — world tabs**: a World row above the Level row; left / right switches world, the strip shows that world's levels.
- Q2 **themes = worlds**: a level's backdrop theme (`data-theme`) decides its world; no `data-world` attribute. Worlds stay their own entity (registry keyed by theme) so they can carry minigames later — none built now.
- Q3 group the existing levels by their theme (overrides the 5-island table).
- Q4 always show the World row.

## Decisions (agent)
- D1 Registry: `src/features/worlds` — `WORLDS`, one world per theme in theme-registry order, label and colour from the theme. A new theme is a new world with no extra line.
- D2 Default world: the theme fallback that exists — no or unknown `data-theme` = `meadow` = the Sunny meadow world. Imported levels follow the same rule.
- D3 Tabs list only worlds that hold at least one playable level (an empty world has nothing to pick).
- D4 Picking a level card from any path (click, import) moves the world to that level's world. Changing world keeps the old pick in state; the strip shows the first level of the new world unless the pick is in it.
- D5 The last world is remembered across reloads in localStorage (`bompers.lobby.world`), read once at start.
- D6 Docs: LEVEL_FORMAT `data-theme` row and the level prompt say the theme also picks the lobby world. No level data edits (grouping is by theme).

## Spread (built-ins)
meadow 5 (start-arena, floating-garden, tree-grove, beach-court, ball-playground — none set a theme), snowy-peaks 3, lava-cave 1, city-rooftops 1; night-sky and underwater 0. Proposal for the owner, not applied: re-theme `beach-court` → `underwater` or `ball-playground` → `night-sky` to even it out.

## Success check
Tests: reducer (world row cycles, level row stays in its world, selectLevel moves world), grouping by theme, default for unthemed; type-check. Smoke: lobby shows World tabs, switching filters the strip.

## Edges
lobby + new worlds feature + LEVEL_FORMAT.md + level prompt. Not: level-file importer, public/levels, app-tasks.json.
