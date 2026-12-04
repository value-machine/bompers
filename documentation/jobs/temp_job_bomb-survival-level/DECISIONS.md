# Decisions — bomb-survival-level

Job: `temp_job_bomb-survival-level`
Updated: 2026-12-03

## Closed

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D2 | co-op or competitive | closed | competitive | loop-refine | owner, 2026-12-03 |
| D3 | lap shape | closed | one lap, one built-in level | loop-refine | owner, 2026-12-03 |
| D4 | lives and winner | closed | per-player stocks, out for the round when spent; last blob standing ends the round; score = seconds survived, ranks the result | loop-refine | clear-winner from D2 + owner concept (score rises with time). Rejected: shared pool (co-op, contradicts D2); timed round with kill scoring (that is versus) |
| D5 | bomb roster in lap 1 | closed | one plain bomb on combat's `explode` (rocket-sized blast); fire / frost / cluster reuse torch and freeze-ray effects in lap 2 | loop-refine | clear-winner: the owner's "we already have items" is honoured by reusing the rocket blast now and the torch / freeze-ray effects next; keeps lap 1 at M |
| D6 | difficulty ramp | closed | bomb rate rises over the round (waves vs smooth curve picked on the options page) | loop-refine | clear-winner that it ramps; the shape is a visible choice → options page |
| D7 | level-prompt rule vs deferral | closed | the level file carries the survival attrs and `LEVEL_FORMAT.md` documents them this lap; level kit / prompt / builder teaching is a follow-up lap | loop-refine | conflict with vision § Levels "every object is level-placeable … taught in the prompt"; resolved by the owner's explicit deferral ("later also becomes available in the level builder") |
| D1 | first world | closed | meadow (default sunny theme of Start Arena); plain bombs stay theme-neutral | loop-refine | owner, 2026-12-03; snowy peaks / lava cave fit frost / fire bombs in later laps |
| D8 | fighting in survival | closed | full versus kit: weapon crates, rockets, torch, freeze ray and headbutt stay on; which weapons fall is the level's existing `data-weapons` (and its drop points); the meadow survival level keeps the default (every weapon) | loop-refine | owner, 2026-12-03; no new rule, reuses level-direction D6 |
| D10 | lives per player | closed | 3 lives (stocks), each a full 4-chunk health bar; a tunable in the match section | loop-refine | clear-winner (Smash-style stock default); rejected 1 life (too short with rockets on), 5 (runs drag) |
| D9 | look: bomb, tell, ramp, lives HUD | closed | 1A candy bomb (ink outline, sparking fuse) + dashed landing ring that shrinks onto the landing spot; 2A waves: every 30 s a "Wave N!" banner, more bombs, 3 s calm between waves; 3B lives as a "×N" number badge by the player emblem, seconds survived replace the score | loop-refine | owner, options page 2026-12-03 |
| D11 | where bombs come from | closed | above the level bounds top, uniform over the bounds width, seeded by the level id; they explode on terrain and blobs (not on physics objects) | loop-plan | clear-winner for lap 1: no new level role (a `bomb-sky` rect is level-builder work, D7); rejected: drop points (crates use them), a new role now |
| D12 | wave-start sound | closed | reuse an existing round & UI cue; a dedicated sound and the bomb whistle go on a later sounds options page | loop-plan | clear-winner: GAME_JUICE § 1 needs a sound, DESIGN_LANGUAGE § 8 needs an owner listen before new files |
| D13 | which deaths cost a life | closed | every elimination, `self` (hold-to-respawn) and `crush` included | loop-plan | clear-winner: `self` already scores like a fall in versus (never dodges a kill); free self-respawns would be an escape with spawn protection |
| D14 | joining mid-round | closed | a late joiner gets the fewest lives any standing player has | loop-plan | clear-winner: rejected fresh 3 lives (beats worn-down players), joining as out (a joiner can't play at all) |
| D15 | music in survival | closed | match loop; the final piece starts from its top once the standing players have two lives or fewer left between them | loop-plan, refined in loop-build | clear-winner: survival has no clock for the timer-keyed final piece. "Two players left standing" was refined in the build: it fired at once in a two-player round |

## Open

| id | topic | status | options briefly | blocked phase |
|----|-------|--------|-----------------|---------------|

## Log

- 2026-12-03 — D2, D3 closed via loop-refine (asked, owner message)
- 2026-12-03 — D1 closed via loop-refine (asked: meadow)
- 2026-12-03 — D8 closed via loop-refine (asked: full versus kit, level decides weapons); D10 clear-winner
- 2026-12-03 — D9 closed via loop-refine (options page: 1A 2A 3B)
- 2026-12-03 — D11–D15 closed via loop-plan (clear-winner)
- 2026-12-03 — D4, D5, D6 closed via loop-refine (clear-winner)
- 2026-12-03 — D7 closed via loop-refine (conflict resolved by owner instruction)
