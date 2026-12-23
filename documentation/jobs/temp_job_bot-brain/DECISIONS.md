# Decisions — bot-brain

Job: `temp_job_bot-brain`
Updated: 2026-12-23

## Closed

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | how a bot feeds input | closed | the bot returns the shared `PlayerInput`; no new input type | loop-refine | clear-winner. The director's `BotInput` is a partial for scripts and stays with it; both end as `PlayerInput` into `stepGame` |
| D2 | what the brain may read | closed | `BotView`: the slices it needs, typed from their own features; `GameState` fits it as is | loop-refine | clear-winner over importing `GameState` from match: match can use bots later without an import cycle |
| D3 | where the runner lives | closed | its own feature `bot-soak`, started by `scripts/bot-soak.mjs` through Vite's SSR loader | loop-refine | clear-winner over a Vitest file (would join the default suite) and over a third-party TS runner (new package) |
| D4 | movement | closed | local rules: probe the ground ahead, simulate the jump arc, no pathfinder | loop-refine | asked for by the task |
| D5 | skill | closed | one number 0–1, linear between an easy and a hard profile | loop-refine | clear-winner over named levels: a later lap can name points on it |
| D6 | what a bot sees | closed | decisions use a snapshot of the opponents that is one reaction delay old; its own body and the ground are always fresh | loop-refine | agent-pick. A person feels their own blob at once but reacts late to others |
| D7 | bots per round in the soak | closed | 2 by default, `--bots` 2–4 | loop-refine | agent-pick: "bot versus bot" |
| D8 | does a bot respawn on purpose | closed | never | loop-build | agent-pick: holding respawn would hide the stuck states the soak looks for |
| D9 | survival in the report | closed | its own attack table | loop-plan | clear-winner: survival scores seconds, not orbs and knockouts |
| D10 | stuck or lost | closed | two findings: hardly moves (game) and moves but gets nowhere (bot) | loop-build | clear-winner: one list mixed game findings with the bot's way-finding |

## Open

None.
