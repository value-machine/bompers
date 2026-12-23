# Decisions — teaching bubbles

Job: `temp_job_teaching-bubbles`
Updated: 2026-12-23

## Closed

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | How players learn the moves | closed | Owner pick 1A: bubbles over your own blob | owner | options page "Bompers first minutes", 2026-12-23 |
| D2 | How long a move stays learned | closed | Per input device until the page closes: rematches and new matches keep it; a device that sits out a match is forgotten | loop-refine | agent-pick; a new friend usually takes a freed pad. Rejected: per match (veterans see it every round), saved in the browser (a new group would never see it) |
| D3 | Order | closed | One bubble per blob: wall jump while on the wall, then run, jump, again in the air, headbutt, then crouch, then rocket jump | loop-refine | wall and basics from the page; the last two wait for the basics the blob can do then (an armed one skips the headbutt), so nothing is taught at once. A move done out of turn counts |
| D4 | When the special moves are useful | closed | Wall jump: airborne and pushing into a wall. Crouch: on the ground and on fire, or hurt in the last 3 s. Rocket jump: a loaded rocket launcher in hand. Wall jump and crouch stay 1.2 s longer | loop-refine | agent-pick; the linger keeps a short slide or a hop from flicking the bubble |
| D5 | A special move nobody does | closed | Its bubble shows for 8 s in total, then stops; the basics stay until done, as on the page | loop-refine | agent-pick; a launcher is held for long stretches and the bubble would nag |
| D6 | Headbutt while armed | closed | Not asked for while a weapon is held (fire shoots then); it comes back unarmed | loop-refine | clear-winner; the bubble must be true |
| D7 | Blob out, dying, frozen, in a kart, round over | closed | No bubble; it comes back when the blob plays on. Spawn protection keeps it | loop-refine | clear-winner; those keys do something else, or nothing, at that moment |
| D8 | Bubble and health hearts | closed | The bubble sits above the hearts; with no room under the HUD cards it goes below the blob | loop-refine | clear-winner |
| D9 | Blobs close together | closed | Bubbles stack without overlapping, each tail still reaches its own blob; a bubble over someone else's blob turns see-through | loop-refine | agent-pick |
| D10 | Size on screen | closed | Fixed on-screen size like the HUD (20 px letters at 1280 wide), not the world's zoom | loop-refine | clear-winner; readable from the couch however far the camera is |
| D11 | Sound | closed | Silent | loop-refine | orchestrator: new sounds need a listening page and an owner pick |
| D12 | Respawn, pause and sound keys | closed | One plain text line at the bottom of the pause menu, in the existing text style, key names from the bindings | loop-build | orchestrator pick, not seen by the owner yet; they were only shown in the removed hint line |

## Open

| id | topic | status | options briefly | blocked phase |
|----|-------|--------|-----------------|---------------|

## Log

- 2026-12-23 — D1 owner pick; D2–D11 closed via loop-refine
