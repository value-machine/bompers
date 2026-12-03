# Development plan: Bomb survival — the meadow survival level

## Summary

- **Goal:** one built-in meadow level where bombs fall in waves, every player has 3 lives, the full versus kit stays on and the last blob standing wins on seconds survived.
- **Why:** the owner's bomb-survival concept (backlog "bomb survival mode"), first slice (D3).
- **Brief:** `BRIEF.md` (problem, success check, in / out, edges)
- **Size:** M — two new small features (`bombs`, `survival`), an ownerless-blast seam in combat, a round-rule branch through match (sim, HUD), one importer attribute, one level.
- **Acceptance test:** `src/features/match/services/gameSim.test.ts` › `gameSim — bomb survival (bomb-survival-level)` (2 tests; ran red for the right reason on 2026-12-03: no bombs, no lives rule). Kept in § Acceptance test below until Phase 2 adds `LevelSettings.roundRule` and `match.survival` (a red test can't be committed: pre-commit runs type-check and staged tests). **loop-build appends it to `gameSim.test.ts` as its first step.**
- **Plan review:** see § Amendments / Notes.
- **Scope / constraints:** deterministic sim (no `Math.random`, combat D6); render-only juice; no new sound files (owner listens first, DESIGN_LANGUAGE § 8).

## Acceptance test

Append to the end of `src/features/match/services/gameSim.test.ts` (uses its `level`, `keys`, `stepFor`, `respawnDelay`, `dt` helpers):

```ts
/**
 * Acceptance test of the bomb-survival-level lap (BRIEF.md § Success check): on a survival level
 * bombs fall from the sky and crater the ground, each player has `match.survival.lives` lives, a
 * player whose last life is spent stays out, and the last blob standing ends the round on top by
 * seconds survived (bomb-survival-level D4, D8–D10).
 */
describe("gameSim — bomb survival (bomb-survival-level)", () => {
  const survivalLevel: LevelDefinition = {
    ...level,
    settings: { ...level.settings, roundRule: "survival" },
    terrain: [
      ...level.terrain,
      { shape: { type: "rect", x: 0, y: 288, w: 800, h: 32 }, materialId: "earth" },
    ],
    spawns: [
      { x: 100, y: 280 },
      { x: 600, y: 280 },
    ],
  };
  const newSurvival = () =>
    createGameState({ level: survivalLevel, tunables: DEFAULT_GAME_TUNABLES });
  const knockOut = (state: ReturnType<typeof newSurvival>, slot: number) => {
    state.players.find((player) => player.slot === slot)!.y = 2000;
    stepFor(state, respawnDelay + 0.1);
  };

  it("should drop bombs that blast the ground when a survival round runs", () => {
    const state = stepFor(newSurvival(), 12);
    const events = state.combat.events;
    expect(events.some((event) => event.type === "explosion")).toBe(true);
    expect(events.some((event) => event.type === "terrainDestroyed")).toBe(true);
  });

  it("should keep a player out and end the round with the last blob standing when its lives are spent", () => {
    const state = stepGame(newSurvival(), keys(), dt);
    const { lives } = DEFAULT_GAME_TUNABLES.match.survival;
    expect(lives).toBe(3);
    for (let life = 0; life < lives; life += 1) knockOut(state, 1);
    const out = state.players.find((player) => player.slot === 1)!;
    expect(out.y).toBeGreaterThan(1000);
    expect(state.round.phase).toBe("ended");
    expect(state.round.winners).toEqual([0]);
    expect(state.rules.scores[0]).toBeGreaterThan(state.rules.scores[1]!);
  });

});
```

## Phase overview

| Phase | Goal | Gate | Status |
|-------|------|------|--------|
| 1 | Combat: ownerless blasts (`explode` public, nullable owner, source `bomb`) | combat tests incl. new ownerless-blast test; tooling pass | Pending |
| 2 | Level + tunables: `data-mode="survival"` → `LevelSettings.roundRule`; `match.survival`, `bombs` tunables | parser tests (valid, unknown → warning); tunables tests | Pending |
| 3 | `survival` feature: lives, out-for-round, seconds survived, last-standing end | `survivalRound.test.ts` | Pending |
| 4 | `bombs` feature: waves, deterministic spawns above the bounds, fall, contact, detonations; renderer (candy bomb + shrinking ring) | `bombsSim.test.ts` | Pending |
| 5 | Match wiring: state slices, step order, scoring / respawn gate, round end, HUD (×N badge, seconds, no timer, wave banner), sound cue | acceptance test green; gameSim + matchRules + matchSound tests | Pending |
| 6 | The level: `public/levels/bomb-meadow.html` + library list | built-in level parse test; one headless smoke run (console clean, bombs logged) | Pending |
| 7 | Docs + decision fold | READMEs, `LEVEL_FORMAT.md`, `GAME_JUICE.md` ledger, `ARCHITECTURE.md`; full tooling pass | Pending |

## Conflict & compliance

- **Applicable rules:** `architecture` (feature granularity, layer consistency), `file-placement`, `code-style` (§ Naming, complexity), `app-code`, `testing`, `game-juice`, `agent-behavior`, `git-workflow` (Model C).
- **File placements** (flat features, layers `api/ services/ types/` + `README.md`, validated against `projectStructure.config.cjs` by `pnpm validate:structure`):
  - `src/features/bombs/{README.md, api/bombsApi.ts, types/bombs.types.ts, services/bombsSim.ts, services/bombsSim.test.ts, services/bombsRenderer.ts}`
  - `src/features/survival/{README.md, api/survivalApi.ts, types/survival.types.ts, services/survivalRound.ts, services/survivalRound.test.ts}`
  - `public/levels/bomb-meadow.html`
  - **No new file in `src/features/match/services/`:** it holds 10 files = `maxFilesPerLayer` (`featureBudgets.config.cjs`). That is why survival rules are their own feature and the acceptance test extends `gameSim.test.ts`.
- **Feature decomposition:** two domain concepts → two features. `bombs` = a falling-bomb hazard (spawn schedule, waves, fall, contact; vocabulary: bomb, wave, fuse, landing ring). `survival` = a round rule (lives, out, seconds survived, last standing). Match stays the composition root and only wires them.
- **Layers / imports:** `bombs` imports `arena` (`rectHitsSolid`, `surfaceBelow`), `player` (`hurtBox`), `level` types, `shared/*` through their APIs. It does **not** import `combat`. It returns detonation points, and match calls combat's `explode` (keeps bombs independent of combat). `survival` imports only `combat` event types and `shared`; match passes it the event log.
- **Naming (code-style § Naming):** role names: `bombs` (not `meadowBombs`), `survival` / `roundRule` (not `bombSurvival` flags inside match), `explode` already role-named. `fallSpeed`: `collectibles/services/skyDrops.ts` has it; `bombsSim.ts` writes a second one-line copy with an F2 marker naming the first. A third copy extracts to `src/shared/utils/`.
- **Database / security:** none (static client game).
- **Testing impact:** new unit tests per new service; acceptance in `gameSim.test.ts`; parser test for `data-mode`; the built-in level is covered by the existing all-levels parse test.
- **Feature README updates:** `bombs`, `survival` (new); `match` (step order, survival branch, HUD); `combat` (ownerless blasts); `level-file` / `level` (`data-mode`); `level-file` built-in list.
- **Reuse / packages:** skipped — no generic subsystem; bombs reuse sky-drop mechanics (deterministic timer, gravity) and combat's blast; seeded randomness via `@/shared/utils/seededRandom` (`seededRandom`, `hashSeed`).
- **Foundation cleanup (deepen-modules):** `Blast.ownerSlot / ownerId` assume every blast has a shooter. Phase 1 makes the owner nullable instead of faking a slot (`-1`) — structural, not a patch. The explosion event's `byPlayerSlot` becomes `number | null`, like `playerHit` / `playerEliminated` already are. No other cleanup on the path.
- **Risks / open questions:**
  - Bombs per wave on a 4-player arena vs 60 fps: bombs are a handful of point bodies; blasts already budgeted by rockets. Cap `bombs.maxActive` (12).
  - Kill credit: a bomb hit sets `lastHitBySlot = null`, so a rocket shove followed by a bomb gives no credit; irrelevant in survival (kills don't score) — recorded in the `survival` README.
  - Solo test play: with one joined player, the round ends when that player is out (not at once).
- **Standards diversions:** none.

## Review contract

- **Rules pinned:** `rules@d5a6656` — the rules listed under Applicable rules.
- **Required lenses:** Pattern & precedent (material: a new round rule), Reuse / packages (skipped, reason above), Feature decomposition (two features), Foundation cleanup (nullable blast owner), Naming.
- **Tooling gate:** [`loop-check/references/rule-audit.md`](../../../.agents/skills/loop-check/references/rule-audit.md) § Tooling pass.
- **Locked decisions:** recorded decisions (vision, READMEs, rules) + `DECISIONS.md` D1–D12 + § Decisions made + Amendments.

### Amendments

| # | Date | Source | Change | Applied to |
|---|------|--------|--------|------------|

## Pattern & precedent

| Field | Value |
|-------|--------|
| **Capability** | A stock-based last-one-standing round with an environmental hazard that ramps in waves |
| **Precedents** | Smash Bros. stock matches; LittleBigPlanet bomb-survival community levels; Worms "sudden death" / Bomberman battle hazards |
| **Aspects reviewed** | win condition; life display; ramp; hazard telegraphing; scoring display |
| **Findings** | Win: last standing with stocks = Smash (aligns). Lives "×N" by the emblem = Smash stock count (aligns). Waves with a banner and short calm = horde / wave-survival games (aligns). Landing marker under falling hazards = common platformer / party telegraph (aligns). Time survived as the score = LBP survival (aligns). |
| **Verdict** | Aligns with precedent |

## Phases

### Phase 1 — Combat: ownerless blasts

**Goal:** a blast with no shooter hurts and pushes everyone in range, through the one `explode` path.

**Steps**
1. `combat/types/combat.types.ts`: `HitSource` adds `"bomb"`; the explosion event's `byPlayerSlot: number | null`.
2. `combat/services/explosions.ts`: `Blast.ownerSlot: number | null`, `ownerId: string | null`, `source: HitSource` (rockets pass `"rocket"`); `hitPlayers` uses `blast.source`. A `null` owner exempts nobody.
3. `combat/api/combatApi.ts`: export `explode`, `type Blast`, and `type CombatContext` (already exported).
4. Consumers of explosion `byPlayerSlot` (`effects/feelCues.ts`, `sound/soundCues.ts`, `effects/effectsRenderer.ts`): handle `null` (unpitched; the world's blast), type-check guides.
5. Test (`combatSim.test.ts`): "should hurt and push every player in range when a blast has no owner".

**Gate:** combat + effects + sound tests; tooling pass.

### Phase 2 — Level setting and tunables

**Steps**
1. `level/types/levelDefinition.types.ts`: `LevelSettings.roundRule?: RoundRule` (`"versus" | "survival"`, type in `@/shared/types/` so match, survival and level-file share it).
2. `level-file/services/levelFileRoot.ts`: `readRoundRule(root, log)` reads `data-mode`; `versus` / left out = versus; unknown → new warning `W25` and versus. Wire into `readLevelSettings`; register W25 in `levelFileIssues.ts`.
3. `shared/config/gameTunables.ts` + types: `match.survival: { lives: 3 }`; new `bombs` section: `power 50` (the rocket's), `size`, `firstWaveDelaySeconds 2`, `waveSeconds 30`, `calmSeconds 3`, `firstIntervalSeconds`, `intervalStep` per wave, `minIntervalSeconds`, `maxActive 12`, `spawnHeightAbove` (units above the bounds top), `fuseSpinHz` (render).
4. Tests: `levelFileParser.test.ts` — "should read the survival round rule when data-mode is survival" and "should warn W25 and use versus when data-mode is unknown".

**Gate:** level-file + tunables tests; tooling pass.

### Phase 3 — `survival` feature

**Steps**
1. `survival/types/survival.types.ts`: `SurvivalState { livesLeft: number[]; out: Set<number> (slots); survivedSeconds: number[]; lastSeq: number }`.
2. `survival/services/survivalRound.ts`:
   - `createSurvivalState(maxPlayers, lives)`.
   - `spendLives(state, events)`: each new `playerEliminated` (by `seq`) costs the victim a life; at 0 the slot is `out`.
   - `canRespawn(state, slot)`.
   - `countSurvived(state, slotsInRound, dt)`: adds `dt` for every joined slot not out; `survivedScores(state)` = whole seconds.
   - `isLastStanding(state, joinedSlots)`: ≥ 2 joined → at most one not out; 1 joined → that one is out.
3. `survivalRound.test.ts` (TDD): life spend, out at 0, no double-count of one event, survived seconds stop when out, last-standing for 1 / 2 / 4 players, a draw when the last two go out in the same step.
4. `survival/api/survivalApi.ts`, `README.md`.

**Gate:** `survivalRound.test.ts`; tooling pass.

### Phase 4 — `bombs` feature

**Steps**
1. `bombs/types/bombs.types.ts`: `Bomb { id, x, y, vy, spawnedAt }`, `BombsState { list, nextId, timer, random seed state, wave }`, `Detonation { at }`.
2. `bombs/services/bombsSim.ts`:
   - `bombWave(seconds, tunables)` → `{ index, calm }`: wave n starts at `firstWaveDelaySeconds + n × (waveSeconds + calmSeconds)`. Drop interval per wave: `max(minIntervalSeconds, firstIntervalSeconds − n × intervalStep)`.
   - `createBombsState(levelId)`: seeded by `hashSeed(levelId)` (`seededRandom`), so a level drops the same pattern every round.
   - `stepBombs({ bombs, bounds, terrain, players, tunables, timeSeconds, dt })`: drop timer (no drops in a calm); spawn x uniform over the level bounds' width, y = bounds top − `spawnHeightAbove`; fall with the match gravity (F2 second copy of `fallSpeed`, marker to `collectibles/services/skyDrops.ts`); a bomb whose box touches solid terrain (`rectHitsSolid`) or a player's hurt box (`hurtBox`) detonates; out of the kill zone → gone. Returns `Detonation[]`.
   - Function sizes within the complexity limits (options objects).
3. `bombsSim.test.ts`: waves and calm timing, deterministic spawns (same level id → same xs), detonation on ground and on a player, max active, vanishing below the kill zone.
4. `bombs/services/bombsRenderer.ts`: candy bomb (ink outline, highlight, fuse with an alternating spark), dashed ring on `surfaceBelow(terrain, span)` shrinking from wide to bomb-size as the bomb nears the ground (D9 pick 1A); pure render, colours from the palette (`GAME_PALETTE`, no hardcoded hex per ESLint), reduced motion keeps the ring (gameplay information) and stops the spark flicker.
5. `bombs/api/bombsApi.ts`, `README.md`.

**Gate:** `bombsSim.test.ts`; tooling pass.

### Phase 5 — Match wiring

**Steps**
1. `gameSim.ts`: `GameState.roundRule`, `survival: SurvivalState | null`, `bombs: BombsState | null` (null on versus levels, so versus is untouched). `createGameState` builds them from `settings.roundRule`.
2. Step order: new **3i `stepFallingBombs`** right after `stepCombat` (before `stepElements`, so this step's explosions reach the physics objects via `blastsThisStep`): `stepBombs` → for each detonation combat's `explode` with `{ ownerSlot: null, ownerId: null, source: "bomb", power: bombs.power, craterShape: the rocket's }`.
3. Step 5: in survival, `spendLives` on the event log, then `stepMatchRules` with a `canRespawn` hook (new optional arg in `matchRules.ts`; default always) and scoring off (`scoreCombatEvents` / `awardOrbs` skipped; `rules.scores` set from `survivedScores`).
4. Step 6: `roundTimer` stays for versus; survival uses `endWhenLastStanding` (`isLastStanding` → phase ended, winners = `roundWinners(scores)`).
5. HUD (`hudRenderer.ts`, no new file): survival hides the timer card; player card shows a "×N" lives badge next to the emblem chip (D9 pick 3B) that pops on a lost life (the existing pop); the score text shows `Ns`; an out player's card dims. Wave banner: "Wave N!" pops in at a wave start over the timer spot for 1.2 s (the result banner's style, `squash` window).
6. Renderer: add the bombs layer above the crates, under the players (draw order DESIGN_LANGUAGE § 5).
7. Sound (`matchSound.ts` snapshot + `soundCues.ts`): wave start cues an existing round & UI sound (no new file); the blast is the existing `explosion` cue via the event.
8. Acceptance test green; `matchRules.test.ts` adds "should not respawn a player when canRespawn says no".

**Gate:** acceptance test + gameSim / matchRules / matchSound tests; tooling pass.

### Phase 6 — The level

**Steps**
1. `public/levels/bomb-meadow.html` (format 2, `data-theme="meadow"`, `data-mode="survival"`, title "Bomb Meadow"): wide stacked layers of cardboard and earth over a small stone core, a few floating cardboard plateaus, 4 spawns spread out, 2 drop points (weapon crates, every weapon), no orb points, no open early fall. Decoration only in the sky.
2. `level-file/services/levelFileSource.ts`: add it to the built-in list.
3. One headless smoke run of the dev build on this level: console clean, explosion events logged, a round ends (cheapest proof, `agent-behavior` § Token budget).

**Gate:** all-levels parse test; the smoke run.

### Phase 7 — Docs and fold

**Steps**
1. `documentation/game/LEVEL_FORMAT.md`: root attribute row `data-mode` (`versus` default, `survival`), warning W25; note that the level kit and prompt learn it in a later lap (D7).
2. `documentation/game/GAME_JUICE.md` § 6 rows: bomb falling (— silent, the ring is the tell; whistle follow-up), bomb blast (= explosion, heavy), wave start (light: the reused cue + banner pop), life lost (= elimination + badge pop).
3. READMEs (combat, match, level-file, level, bombs, survival); `ARCHITECTURE.md` feature list.
4. Fold `DECISIONS.md` closed rows into their homes (survival / bombs / match READMEs, vision § Levels note for D7).
5. Full tooling pass.

**Gate:** full tooling pass; acceptance test green.

## Notes during development

(Leave empty in the initial plan.)

## Decisions made

| # | Topic | Choice | Precedent? |
|---|-------|--------|------------|
