# Decisions — lobby-computers

Job: `temp_job_lobby-computers`
Updated: 2026-12-23

## Closed

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | adding and removing a computer | closed | a "Computers" row in the menu, left / right or tap | owner pick (page Q1 A) | rejected: on the empty card; one fill switch |
| D2 | skill | closed | one setting for all: Easy, Normal, Hard, starting on Normal; dots on each computer's card | owner pick (Q2 A) | rejected: per computer; five steps |
| D3 | how a computer looks | closed | an antenna on the helmet, ball in the player colour | owner pick (Q3 A) | rejected: visor; name tag. A dark helmet stays reserved for teams |
| D4 | levels computers play badly | closed | people only: greyed out while a computer has joined | owner pick (Q4 B, not the recommended note) | owner's note: "We should fix that or the levels". Temporary per level: one list in `lobby/services/peopleOnlyLevels.ts` |
| D5 | whose place a joining person takes when all are full | closed | the last computer's | loop-refine | clear-winner: also the one "left" on the row removes |
| D6 | a chosen level turns people-only | closed | the first open level of its world, else of the first world with one; the choice itself is kept and comes back when the computers leave | loop-plan | clear-winner over changing the choice |
| D7 | a world with only people-only levels | closed | its tab is greyed out and skipped | loop-plan | City Rooftops today |
| D8 | skill numbers behind the names | closed | 0.2 / 0.5 / 0.85 | loop-plan | agent-pick; tuning by feel is the owner's |
| D9 | where computers live in a match | closed | beside `inputSources`, not in it | loop-plan | clear-winner: everything that listens to people (pause, bubbles, restart) stays as it is |
| D10 | imported levels | closed | always open to computers | loop-plan | nobody measured them; only built-in levels are on the list |
| D11 | wins of a computer | closed | counted by its place, shown like a person's | loop-plan | round-flow D5 counts by device; a computer has none |
| D12 | the only person's pad is unplugged | closed | Start is off until a person is connected | loop-check review | clear-winner: such a round would have computers alone |
| D13 | where a round's computers live in code | closed | their own small feature, `computer-players` | loop-check | `match/services` is at its file budget; no waiver |

## Open

None.
