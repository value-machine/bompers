# Decisions — round flow

Job: `temp_job_round-flow`
Updated: 2026-12-23

## Closed

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | Start of a round | closed | Alone: hold one second; two or more: one press; every round opens with "Ready… GO!" | loop-refine (owner, options page 3A) | nobody can be hurt and the clock waits until GO |
| D2 | End of a round | closed | Result with wins so far; jump replays, left / right picks another level first, back = lobby; solo survival shows time and best | loop-refine (owner, options page 2A) | keeps lobby D5 |
| D3 | A draw | closed | Gives nobody a win | loop-refine | clear-winner; a win is being ahead of everyone; rejected: a win for each, which makes the count say nothing |
| D4 | Rounds that count | closed | Two or more players, versus and survival alike | loop-refine | clear-winner; a player alone would win every round |
| D5 | Players leaving or joining | closed | Wins follow the device: rejoining on the same keys or pad keeps them, in any slot; a new device starts at 0; only players of the finished round are shown | loop-refine | agent-pick; rejected: by slot, which hands a friend's wins to whoever takes the free colour |
| D6 | Who steers the level choice | closed | Any player of the round, one shared choice | loop-refine | clear-winner; pause D1 and lobby D3 |
| D7 | Accidental choices | closed | Only fresh presses after the existing 2 s result lock count; a held stick or jump does nothing until released | loop-refine | clear-winner; no auto-repeat |
| D8 | Which levels | closed | All playable levels, world by world, wrapping; the lobby follows the level that was played | loop-refine | clear-winner; one world only would hide most levels |
| D9 | Hurt before GO | closed | Hits do no damage; what would knock a blob out (fall, crush, respawn hold) puts it back on its spawn or does nothing; at GO a blob with no ground anywhere under it goes back to its spawn, except a kart's driver, who steered there | loop-refine | clear-winner; without the last part a push just before GO kills just after it |
| D10 | Before GO the sim | closed | Runs in full except bombs, drops, scoring and the clock; bomb waves count from GO | loop-refine | clear-winner; balls and karts keep behaving, and nothing needs a second movement path |
| D11 | Sound | closed | `round-start` stays on the first frame: its take is countdown ticks, then a "go" | loop-refine | clear-winner; nothing new needed |
| D12 | Best survival time | closed | Whole seconds per level in localStorage, solo only; lobby gravity and weapons don't split it | loop-refine | agent-pick |

## Open

| id | topic | status | options briefly | blocked phase |
|----|-------|--------|-----------------|---------------|

## Log

- 2026-12-23 — D1–D2 closed via loop-refine (owner), D3–D12 closed via loop-refine
