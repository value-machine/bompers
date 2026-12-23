# Decisions — crouch-and-freeze-credit

Job: `temp_job_crouch-and-freeze-credit`
Updated: 2026-12-23

## Closed

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | does crouching block blasts | closed | yes, a crouching blob loses no heart to rockets and homing missiles; push and roll stay. Bombs from the sky still hurt it | owner, 2026-12-23 | the crouch already halved blast damage on paper, but the roll ended it before the damage was counted. Sky bombs are marked `ignoresCrouch` on the attack, not checked by level or mode: else crouching on the stone core would last forever |
| D2 | is a freeze or a shove a "hit" for credit (fair-credit-respawns O1) | closed | a freeze counts, a shove doesn't: the last player who hit or froze the blob gets the credit | owner, 2026-12-23 | the ray that completed the block gets it; the window counts from when the blob is free again; a later hit takes it over. A shove is a push that is no hit: chill or spray push, a bump, a push during spawn protection |
| D3 | a hit the crouch blocked, then a fall | closed | counts for the attacker, as before this lap | orchestrator review | it is an attack, not a shove; else crouching at an edge would also cost the attacker the knockout. Rejected: no credit without damage (built first, then undone) |
| D4 | when the crouch bubble goes | closed | the latest hit decides: one that ignores the crouch takes the bubble away; being on fire still shows it | loop-build | crouching at the end of a burn skips its second chunk (fire-burn D10), so the bubble is true while burning |

## Open

None.
