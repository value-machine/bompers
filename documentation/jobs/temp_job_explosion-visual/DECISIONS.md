# Decisions — explosion-visual

Job: `temp_job_explosion-visual`
Updated: 2026-12-04

## Closed

| id  | topic                                    | status | choice                                                        | source      | notes                                                                                                                                                                                                                                                 |
| --- | ---------------------------------------- | ------ | ------------------------------------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Which explosion                          | closed | A. "Popcorn cloud" (over B. Bubble ring, C. Confetti blossom) | loop-refine | Owner pick on the options page                                                                                                                                                                                                                        |
| D2  | Radius ring                              | closed | No ring                                                       | loop-refine | Owner pick                                                                                                                                                                                                                                            |
| D3  | Whose blast                              | closed | Same fire colours for every blast                             | loop-refine | Owner pick                                                                                                                                                                                                                                            |
| D4  | Shake for a blast bigger than a rocket's | closed | Cap at the heavy tier (6 px); was up to 9 px                  | loop-refine | Owner pick; code now matches GAME_JUICE § 2                                                                                                                                                                                                           |
| D5  | Blast behind or around the blobs         | closed | Around: three of the seven puffs draw over the players        | loop-build  | Owner feedback on the options page: "it looks like the explosion is behind vs around the bompers". Changes DESIGN_LANGUAGE § 5 (effects never cover a player outline): one exception. Agent's reading of "around"; the owner judges it on the preview |
| D6  | Quieter sound for small blasts           | closed | Not built                                                     | loop-build  | clear-winner: every weapon's blast is the rocket's size; add it with the first smaller blast                                                                                                                                                          |

## Log

- 2026-12-04 — D1–D4 closed via loop-refine (asked, options page)
- 2026-12-04 — D5 closed via loop-build (owner feedback), D6 (clear-winner)
