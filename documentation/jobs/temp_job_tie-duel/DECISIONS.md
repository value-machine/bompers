# Decisions — tie-duel

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | a tie at 0:00 | closed | a duel between the tied blobs, one heart each; the last one standing wins; the others watch | owner (options page, 2026-12-24) | rejected: next point wins, keeping the draw. round-flow D3 holds for the draws that are left |
| D2 | what ends a blob's duel | closed | any knockout, a fall, a crush, the respawn button; late joiners wait for the next round | orchestrator | |
| D3 | when a duel is a draw | closed | the last ones out go in the same step, or 30 seconds pass | orchestrator | bots: 0 of 6 duels in 60 real rounds; 13 of 71 with a tie forced between two, all from two blobs headbutting each other at once |
| D4 | crown and clock in the duel | closed | no crown until somebody wins it; the clock shows "+" (as on the page) and counts down its last 10 seconds | loop-build | several share the lead, so a crown would point at nobody; without a countdown the draw would come out of nowhere |
| D5 | sound | closed | the `round-start` take, then the final music from its top | loop-build | reused, as for a survival wave, until the owner picks one |
| D6 | how one heart is made | closed | the match's own `maxHealth` is 1 from the duel on | loop-build | clear-winner: respawn, health pickups, HUD and bots all read it. Rejected: a rule of its own in each |
| D7 | who watches | closed | out of play like a knocked-out player, without a knockout; their cards dim | orchestrator, loop-build | the page drew them dimmed in the arena |
| D8 | how the duel starts | closed | 0.6 s with nobody in play, then each on a spawn, apart, unarmed, with the usual spawn protection | loop-build | the respawn queue does it, so fire, ice, karts and rockets from before are gone |
