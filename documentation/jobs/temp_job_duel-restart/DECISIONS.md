# Decisions — duel-restart

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | the last blobs of a duel go out in the same step | closed | the duel starts again between them | owner, 2026-12-25 | replaces the draw of tie-duel D3. Bots, ties forced between two: 13 draws in 71 duels before, none in 44 after |
| D2 | the clock | closed | 30 seconds for the whole duel, restarts included; time up is a draw | orchestrator | else it could go on forever |
| D3 | too little time for another bout | closed | a draw when the intro and the spawn protection (3.1 s) no longer fit | orchestrator | nobody could be hurt in it |
| D4 | what a restart shows and sounds | closed | "One heart!" and its cue again; the final music plays on | orchestrator | |
