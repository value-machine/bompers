# way-finding

## Purpose

How a blob can get about a level: where a move would end, and the shortest way from one place to another. Read off the terrain alone, so a new level needs no notes for it. Used by the computer player (`bots`); it never moves a blob and never touches the round.

## Structure

| Layer    | Path                        | Purpose                                                                                                              |
| -------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Types    | `types/wayFinding.types.ts` | `MovePlan`, `Forecast`, `Footing`, `ResetPoint`                                                                      |
| Services | `services/forecastRun.ts`   | A forecast under way: its world, its body, what is solid                                                             |
| Services | `services/partForecast.ts`  | Moving parts in a forecast: ride, push, crush                                                                        |
| Services | `services/moveForecast.ts`  | `forecastMove`: a coarse blob run forward (run, jump, wall jump, headbutt, headbutt reset)                           |
| Services | `services/movePlans.ts`     | The moves a player could make, one list for the bot's choice and for the map's links                                 |
| Services | `services/routePlaces.ts`   | The places on the map: ground, moving parts, headbutt resets                                                         |
| Services | `services/routeLinks.ts`    | The links from a place, one forecast at a time                                                                       |
| Services | `services/planetGround.ts`  | Levels with planets: the pull off a coarse table, "so far along the ground" (the nearest planet: shared `localDown`) |
| Services | `services/routeMap.ts`      | `routeMapOf`: the round's map, built and kept up to date a few forecasts per sim step                                |
| Services | `services/routeSearch.ts`   | `routeTo`: seconds to a goal from any place                                                                          |
| API      | `api/wayFindingApi.ts`      | The public seam                                                                                                      |

How the map and the forecast work is told once, at the head of `routeMap.ts` and `moveForecast.ts`.

## Dependencies

- `landingBelow` tells where a falling thing lands: crates and bombs, for `bots`.
- `arena` (terrain queries, moving part bodies) through its `api/`. Shared: `levelMotion`, `dropMotion`, tunables.
- Used by `bots`.

## Decisions

- A link is a forecast of a move from the same list a bot picks from, so a route never asks for a move the bot does not have (bot-levels D1).
- One map per terrain grid, shared by all bots, in a `WeakMap`: a cache that grows back, so bot memory stays plain values (bot-levels D2).
- At most 6 forecasts per sim step for all bots together, 2 right after a step in which a bot weighed its moves. Work is counted in forecasts, never in time, so a seed replays the same way. A map takes some seconds to grow; until a way is known a bot goes as the crow flies.
- A crater makes stale only the places and links whose flight passed its chunks.
- A landing on the last bit of ground is a near miss: it counts for two seconds more, in a route and in a bot's choice (bot-gaps D2).
- A move that needs a moving part is tried at eight moments of the part's round; its cost includes the average wait.
- Around planets (planet-gravity D28) it is the same forecast, map and search. A forecast makes each step in the body's own frame; places are read along lines in to each planet's middle instead of down columns; headbutts are planned as the body sees them and aimed in the game's sixteen ways. A drain is deadly, and getting past one by less than 40 units is a near miss.
- Bots read the pull off a table (`pullAt`), the round itself asks `downAt`. A forecast between planets skips looking for ground where a square around it holds none: ground is only ever blown away, so open space stays open.
- Around planets the map takes 3 forecasts per step (1 beside a bot that weighs its moves): one costs about twice as much there.
- **Streams (planet-decor D16):** a point every 112 units along a stream is a place on the map, with the way on along it and the ways out (jump, headbutt, crouched through) as links. A forecast knows the flow; carried for a quarter of a second it ends as a `ride`. A pickup on the line is reached by riding past it.

## Known limits

- Rolls are not forecast. A place only a roll reaches has no route.
- Parts that spin or swing are things to look out for, not places to ride; around planets no moving part is.
- A map ignores balls, karts and other blobs, and moving parts that only block the way.
