# Development plan: Bot brain and soak runner

## Summary

- **Goal:** a pure computer player and a headless runner that measures many bot rounds.
- **Why:** balance hints and long-run errors without people playing.
- **Brief:** `BRIEF.md`
- **Size:** M — two new small features and a script; no existing feature code changes.
- **Acceptance test:** `src/features/bot-soak/services/soakRound.test.ts`
- **Plan review:** Done 2026-12-23 — one merged reviewer over all lenses instead of the fan-out (weekday token rule)
- **Scope / constraints:** no new package, no balance number, no protected file, nothing reachable in the game.

## Phase overview

| Phase | Goal | Gate | Status |
|-------|------|------|--------|
| 1 | Runner plays and measures one round (POC: `stepGame` runs headless) | acceptance test runs and fails on bot behavior only | Done |
| 2 | The brain: view, memory, movement, goals, attack | `features/bots` tests + acceptance test | Done |
| 3 | Soak over all levels, report, script | `pnpm soak:bots` prints the table; tune the bot (not the game) on what it shows | Done |
| 4 | READMEs, ARCHITECTURE, decision log | tooling gate list | Done |

## Design

**The seam.** `botInput(view, slot, memory)` → `{ input, memory }`. Called every sim step. No mutation, no clock, no `Math.random`: time is `view.timeSeconds`, randomness is `nextRandom` on a number in the memory.

**`features/bots`** (one concept: the computer player)

| File | Role |
|---|---|
| `types/bots.types.ts` | `BotMemory`, `BotProfile`, plain values only |
| `services/botView.ts` | `BotView`: the slices a bot reads (`GameState` fits structurally); own blob, live rivals |
| `services/botProfile.ts` | skill 0–1 → reaction, decision interval, aim error, lead, trigger gap, dodge chance |
| `services/botPerception.ts` | snapshots of rivals, read one reaction delay late |
| `services/moveForecast.ts` | where a move ends: a coarse body run forward against the live terrain (`isSolidAt`), so holes and edges need no special case |
| `services/botMoves.ts` | candidate moves (stand, walk, hop, jump, jump + dive, air steer, wall jump), scored by time to the goal; a lethal end loses to any safe one; burning ground and bombs cost |
| `services/botGoals.ts` | crate, orb, health, rival at the weapon's range; a detour when it makes no progress |
| `services/botAttack.ts` | aim and trigger per weapon; headbutt when unarmed or the rival is frozen |
| `services/botBrain.ts` | `createBotMemory`, `botInput` |

**`features/bot-soak`** (one concept: playing rounds headlessly and measuring them): `soakRound` (one round, inputs from bots, errors caught), `roundRecorder` (combat events → tallies; NaN and stuck watch), `soakReport` (sums and markdown). `scripts/bot-soak.mjs` loads it through Vite SSR and splits levels over worker processes.

**Public seams:** `features/bots/api/botsApi.ts`, `features/bot-soak/api/botSoakApi.ts`.

**Attribution** (A2). Read from the combat events, never from what a blob holds now:
- Launcher: rockets before the step plus the ones fired in it, minus those still flying, pair in order with this step's rocket explosions; a hit sits exactly on its explosion.
- Knocked off the map: credit is the event's own `byPlayerSlot`; the attack is the last hit another player landed on the victim, forgotten on elimination. Falls and crushes nobody gets credit for are counted apart.
- Fire with a credit is the torch (a burning blob's bump included); without one it is burning ground.
- A shatter's extra chunk goes to the freeze ray, the rest to what broke the block. Damage is what the victim really lost.
- Not visible in events, so stated in the report: a push without damage (spawn protection, own rocket jump, chill and slide) before a fall.

## Conflict & compliance

- Applicable rules: architecture, file-placement, code-style, app-code, testing, agent-behavior, git-workflow, security (nothing applies).
- File placements: all inside the `src/features/*/{api,services,types}` and `scripts/*.mjs` whitelists.
- Reuse / packages: skipped — game-specific rules; behavior-tree and steering packages would add a dependency for less than they save.
- Foundation cleanup: none — no existing feature code is touched. `moveForecast` is a coarse forecast, not a second controller: it must not be used to move a real blob.
- Performance: about 8 forecasts of ≤ 200 coarse steps, at the decision rate (5–12 per second per bot), not every step.
- Risks: the forecast drifts from the real controller (accepted: re-planned each decision); bots are not people, so the table is a hint.
- Standards diversions: none.

## Review contract

- **Rules pinned:** `rules@a2e4330` — architecture, file-placement, code-style, app-code, testing.
- **Required lenses:** Pattern & precedent, Feature decomposition, Naming. Reuse and Foundation cleanup skipped (reasons above).
- **Tooling gate:** `loop-check/references/rule-audit.md` § Tooling pass.
- **Locked decisions:** `DECISIONS.md`.

### Amendments

| # | Date | Source | Change | Applied to |
|---|------|--------|--------|------------|
| A1 | 2026-12-23 | plan-review (contract) | name both `api/` files | Design |
| A2 | 2026-12-23 | plan-review (promoted by the agent) | attribution rules rewritten: point-blank rockets, credit window, ownerless hits, ground fire, shatter bonus, overkill | Design § Attribution |
| A3 | 2026-12-23 | plan-review (promoted by the agent) | survival levels reported apart from the versus totals, with a time cap | Phase 3 |
| A4 | 2026-12-23 | plan-review (promoted by the agent) | `moveForecast` carries the second-copy marker (code-style F2); the script gives Node jsdom's `DOMParser` (already a dev dependency) | Phases 2, 3 |

## Pattern & precedent

| Field | Value |
|-------|--------|
| **Capability** | A computer player for a platform fighter, plus automated play for balance |
| **Precedents** | Smash-style CPU players (input-level bots with a level number), Quake III bots (reaction time and aim error as skill), automated playtesting in studios |
| **Aspects reviewed** | input seam, skill model, navigation, fairness, determinism |
| **Findings** | Input seam, skill as reaction + aim error, seeded runs: align. No navigation graph: diverges, asked for by the task; costs quality on levels with long detours |
| **Verdict** | Aligns with precedent |

## Notes during development

- `main` moved during the lap (#169–#177, merged in): kill credit now survives ownerless hits (recorder follows), and each soak round passes its own `roundSeed`. The soak starts at GO (`opensReady` off).
- Check review (one reviewer): fixed the headbutt forecast (it landed at half its length, so bots dived off edges), chill in the forecast, `stuck` against `lost`, the capped problem list, survival points, results lost on a bad `--out`.
- Round cost: about 5 ms per simulated second on most levels, 40 on Ball Playground (balls and karts); the brain itself is a small share.
- Tuning touched only the bot: a hop for pickups just overhead, giving up on what it can't reach, wriggling loose, spraying from closer.

## Decisions made

| # | Topic | Choice | Precedent? |
|---|-------|--------|------------|
