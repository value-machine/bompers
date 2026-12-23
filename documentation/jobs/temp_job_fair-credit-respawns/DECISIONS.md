# Decisions — fair-credit-respawns

Job: `temp_job_fair-credit-respawns`
Updated: 2026-12-23

## Closed

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | who a ground fire belongs to | closed | whoever lit the sample the fire spread from, kept per sample; where two fires meet, the one that gets there first | loop-refine | clear-winner: follows the front's own rule. Rejected: one owner per fire (two fires merge), nearest torch user (a guess) |
| D2 | which hits replace the recorded attacker | closed | only a hit by another player; an uncredited or own hit keeps the earlier one and its time | loop-refine | clear-winner from the vision (§ Falling off the map: "the last player who hit them"). The window still runs from that player's hit |
| D3 | a kill by an ownerless blast or fire | closed | stays uncredited, also inside the window | loop-refine | recorded: combat README (owner, v0.45.0, bomb-survival-level D5); only falls, crushes and self-respawns read the window |
| D4 | what "ground below" means | closed | something solid (terrain or a moving part's position now) straight below the middle of the spawn, down to the level's bottom | loop-refine | clear-winner. Rejected: any sample under the body's width (a crumb at the edge would count) |
| D5 | no open spawn has ground | closed | the spawn(s) with the shortest sideways way to remaining terrain (moving parts left out), so the player can steer to it; with no ground left at all, every open spawn as before | loop-refine | agent-pick: keeps the GDD § 6 predefined points. Rejected: farthest from opponents over a hole (a free death), a new point above the ground (not a predefined spawn) |
| D6 | bomb seed | closed | level id plus a round seed; the game draws a random one per round, the sim defaults to 0 (the pattern before this lap) | loop-refine | supersedes bomb-survival-level D11's "seeded by the level id" (loop-plan pick), asked for by the orchestrator. Rejected: a rematch counter (the first round would always repeat) |

## Open

| id | topic | status | options briefly | blocked phase |
|----|-------|--------|-----------------|---------------|
| O1 | is a freeze or a shove a "hit" for credit | open | A both count / B a freeze counts, a shove doesn't / C neither (as now) | none: cut out of this lap |

O1 grounding: the vision credits the last player who "hit" the victim; combat records only `applyHit`. The freeze ray does "no damage" and a frozen blob is "a puck anyone can shove" (ice-frozen-blobs D1), which describes the play but not its credit. No record settles it.
