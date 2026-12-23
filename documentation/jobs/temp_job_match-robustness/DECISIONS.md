# Decisions — match robustness

Job: `temp_job_match-robustness`
Updated: 2026-12-23

## Closed

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | Way back after repeated errors | closed | Open the pause menu; Resume tries again, Main menu leaves | loop-refine | clear-winner; rejected: going to the lobby without asking (drops a round that may recover) |
| D2 | What counts as repeated | closed | 30 failed frames without 60 good frames in a row between them | loop-refine | agent-pick; about half a second at 60 fps, and an error every other frame still counts |
| D3 | Hidden tab on the round-result screen | closed | Pause opens there too | loop-refine | clear-winner; pause D5, one rule everywhere |
| D4 | Coming back to the tab | closed | The menu stays open until a player resumes | loop-refine | clear-winner; nobody is hit while still sitting down |
| D5 | Lobby music while hidden | closed | Holds, and continues when the tab is visible | loop-refine | agent-pick; "quiet the music while hidden" read for both screens |
| D6 | Restoring baked textures | closed | Build the backdrop again in place with the last frame's position | loop-refine | clear-winner; rejected: canvas-baked copies (memory, different edges) |

## Open

| id | topic | status | options briefly | blocked phase |
|----|-------|--------|-----------------|---------------|

## Log

- 2026-12-23 — D1–D6 closed via loop-refine
