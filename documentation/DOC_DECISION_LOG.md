# Decision log

History of the decisions jobs made: what was chosen, what was rejected, and why. It is a record, not guidance — the rule, skill, feature README or vision that a decision governs states what applies now, and agents act on that file, never on this log.

- **One heading per job:** `## <job-key> — <branch>`, newest first. The job key is the lap slug (`documentation/jobs/temp_job_<slug>/`). Find the PR from the branch (`gh pr list --head <branch> --state all`) and the first release from the merge commit (`git tag --contains <commit>`).
- **Cite with the job key:** `(skill-loop D53)`. Ids restart at D1 in every job, so a bare `D53` is ambiguous.
- **Who writes it:** `loop-ship` appends the lap's closed rows from its scratch `DECISIONS.md` in the ship commit ([`loop-ship`](../.agents/skills/loop-ship/SKILL.md)). Earlier job logs were deleted in #16; only the ones still cited are restored below from `a920c0d^`.

## planet-gravity — feat/local-down

Gravity with a direction, for levels with several planets. First lap: the groundwork, nothing changes in play. Second lap (feat/planet-walk): walk and jump on planets.

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | left and right on a planet | closed | along the ground: right is always clockwise. A menu setting offers "by the screen" instead: read from the screen when you start or change direction, kept while you hold | owner (options page, 2026-12-26) | owner's note: "Options menu to toggle between clockwise counter clockwise and screen relative left/right with lookup at direction change. Default is always along the ground." Rejected as default: keep going while you hold |
| D2 | pull between planets | closed | all planets pull together | owner (options page) | rejected: the nearest takes over, only inside a ring |
| D3 | showing the crossover | closed | nothing extra, only the turning blob | owner (options page) | rejected: the planet lights up, coloured areas |
| D4 | rockets | closed | bend a little toward the planets | owner (options page) | rejected: straight, bending hard. Levels without planets keep straight rockets |
| D5 | falling out | closed | a small drain in space with its own pull; sides and top stay free space | owner (options page) | rejected: all four edges, only the bottom |
| D6 | first planet level | closed | one big planet and two smaller ones | owner (options page) | |
| D7 | the control setting | closed | one setting shared by everyone, next to the menu options, at once in effect and kept; a small lap of its own after walking on planets | orchestrator | |
| D8 | groundwork first | closed | one place answers "which way is down here, and how strong" (`downAt`), every body asks it; proven by replays equal to main | orchestrator | 28 rounds of up to 60 s on 14 levels, scripted and with bots: every step equal |
| D9 | how a blob plays on a planet | closed | the same controller, run in the blob's own upright frame: terrain and velocity are turned about its centre | loop-plan | rejected: a second controller for planets, or a special case per move. Existing levels: 28 rounds equal to main at every step |
| D10 | level syntax | closed | a `gravity` circle on the planet's own circle, with `data-pull` | loop-plan | a separate element, so the pull outlives the ground. Any source replaces straight-down gravity |
| D11 | the bottom of a planet level | closed | free space, like the sides and top, until the drain (D5) comes | loop-build | nobody can fall out yet |
| D12 | computers on planet levels | closed | cannot be picked together, until they find their way around planets | loop-build | the existing people-only rule |
| D13 | close to the ground | closed | a planet's own pull wins on its ground; the others come in over 80 units | loop-build | refines D2: summed all the way down, a neighbour tilted the pull by up to 25 degrees and half of the crater rims could not be walked out of |
| D14 | where pulls cancel | closed | 5 % of gravity is left, toward a planet | loop-build | a still blob at the weakest spot lands within 2 s |
| D15 | steering in the air | closed | as strong as the pull there | loop-build | at full strength, holding right could circle for 19 s; now 10 s at most, 4.4 s without steering |
| D16 | the control setting, built | closed | a "Planet controls" row below the volumes, in the lobby and the pause menu; the match translates the players' left / right before the sim | loop-build | the sim, computers and recorded rounds know no setting. Letting go, coming back after a knockout or switching the setting reads the screen anew; exactly on a planet's side a run goes along the ground. A stick slack for under 0.08 s, or less than half way over, is a wobble and keeps the run; in the air the run keeps its way round while down turns |
| D17 | how drops fall | closed | crates, orbs and bombs only have a fall speed, always toward the down of the place they are at | loop-build | they land on a planet from anywhere (1.5 s at most on the test level), never circle and never hang. Rejected: free flight like balls, which can circle for half a minute |
| D18 | which planet gets a crate | closed | the one that pulls hardest at the drop point; drop points take turns, so the author puts one above every planet | loop-build | rejected: the game placing drops itself |
| D19 | hard-hit balls | closed | the air slows a ball around planets by 30 % of its speed per second | loop-build | without it one hit at 1300 still flew after 40 s; with it 15 s at most |
| D20 | rockets | closed | owner's number (1150) as `combat.rocket.planetBend`; the speed stays; a homing missile on a target does not bend | loop-build | its own steering would fight the bend |
| D21 | karts on planet levels | closed | left out at import with W27 | orchestrator | a kart drives and hops down the page |
| D22 | debris, goo and knockouts | closed | everything thrown off falls toward the down where it is; goo stains on planets do not run | loop-build | a run goes down the page and would cross a planet sideways |
| D23 | cost of a step on planets | closed | one reading of the terrain field clears a whole box or a stretch of the ground scan | loop-build | 0.66 → 0.09 ms per step with four players and rockets (0.055 without planets); a test compares it with reading every point |
| D24 | flames | closed | a burning blob's flames, steam and leaps turn with the down there; flames on burning ground stay as they are for now | loop-build | ground flames are grouped in columns of the page; planets need that grouping per side |
| D25 | the drain | closed | role `drain`: one more source in the sum of pulls, full out to 2.5 × its radius, gone inside it; out like falling out | orchestrator, numbers loop-build | from the options page (reach 75, hole 30): jumps without steering end in it about 1 in 9 times; a headbutt away gets clear from 75, a blob doing nothing from about 200 |
| D26 | far out in space | closed | more than 350 above every surface the least pull grows to full gravity over 300 | loop-build | a blast at 1200 kept a blob off the screen for up to 9.5 s; now 3.3 s at most at 2000. Jumps between planets are unchanged. Rejected: kill lines closer by (sides and top stay free, D5) |
| D27 | points near a drain | closed | import leaves out spawns and drop points whose fall ends in a drain (W29) | loop-build | rejected: moving them, which hides the mistake from the author |

## duel-restart — claude/duel-restart

A double knockout starts the one-heart duel again instead of ending it in a draw.

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | the last blobs of a duel go out in the same step | closed | the duel starts again between them | owner, 2026-12-25 | replaces the draw of tie-duel D3. Bots, ties forced between two: 13 draws in 71 duels before, none in 44 after |
| D2 | the clock | closed | 30 seconds for the whole duel, restarts included; time up is a draw | orchestrator | else it could go on forever |
| D3 | too little time for another bout | closed | a draw when the intro and the spawn protection (3.1 s) no longer fit | orchestrator | nobody could be hurt in it |
| D4 | what a restart shows and sounds | closed | "One heart!" and its cue again; the final music plays on | orchestrator | |

## tie-duel — claude/tie-duel

A versus round that ends level is settled in a one-heart duel (second of two laps from the last-30-seconds options page).

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | a tie at 0:00 | closed | a duel between the tied blobs, one heart each; the last one standing wins; the others watch | owner (options page, 2026-12-24) | rejected: next point wins, keeping the draw. round-flow D3 holds for the draws that are left |
| D2 | what ends a blob's duel | closed | any knockout, a fall, a crush, the respawn button; late joiners wait for the next round | orchestrator | |
| D3 | when a duel is a draw | closed; the first half replaced by duel-restart D1 | the last ones out go in the same step, or 30 seconds pass | orchestrator | bots: 0 of 6 duels in 60 real rounds; 13 of 71 with a tie forced between two, all from two blobs headbutting each other at once |
| D4 | crown and clock in the duel | closed | no crown until somebody wins it; the clock shows "+" (as on the page) and counts down its last 10 seconds | loop-build | several share the lead, so a crown would point at nobody; without a countdown the draw would come out of nowhere |
| D5 | sound | closed | the `round-start` take, then the final music from its top | loop-build | reused, as for a survival wave, until the owner picks one |
| D6 | how one heart is made | closed | the match's own `maxHealth` is 1 from the duel on | loop-build | clear-winner: respawn, health pickups, HUD and bots all read it. Rejected: a rule of its own in each |
| D7 | who watches | closed | out of play like a knocked-out player, without a knockout; their cards dim | orchestrator, loop-build | the page drew them dimmed in the arena |
| D8 | how the duel starts | closed | 0.6 s with nobody in play, then each on a spawn, apart, unarmed, with the usual spawn protection | loop-build | the respawn queue does it, so fire, ice, karts and rockets from before are gone |

## leader-crown — claude/leader-crown

The leader wears a crown and the clock jumps at 0:30; the rules stay the same (first of two laps from the last-30-seconds options page).

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | how you see who leads | closed | a crown on the leader's helmet, all round; it hops to whoever takes the lead | owner (options page, 2026-12-24) | rejected: crown only in the last 30 s, a marked score card, nothing |
| D2 | who wears it | closed | every top scorer when some but not all share the lead; nobody while all scores are equal | owner (page), orchestrator (equal scores) | also nobody for a player alone and in survival |
| D3 | how the last 30 seconds are announced | closed | the clock gets 1.3 times as big and orange at 0:30 and stays so; the pulse stays in the last 10 s | owner (options page) | supersedes the orange at 0:10. Rejected: big words, a one-second stop, only the music |
| D4 | rules in the last 30 seconds | closed | unchanged: 2, 1 and −1 to the end | owner (options page) | rejected: double points, a bounty on the leader, star rain |
| D5 | crown and weapon barrel | closed | a barrel pointing up comes out through the crown, its mouth free | loop-build | clear-winner. Rejected: sliding the crown aside, because a computer's antenna stands there |
| D6 | sound of a lead change | closed | none of its own | loop-build | a knockout, a star or a fall causes it and is heard; the clock's jump falls on the start of the final music |

## bot-gaps — claude/bot-gaps

Bobsled Run and Crystal Gap open to computer players, so no built-in level is people-only any more.

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | which way a bot expects its headbutt to go | closed | the way the aim magnet bends it, read from the dive feature | loop-build | clear-winner. The magnet leads a rival, so up at a falling one could become straight off the island. Rejected: a wider safety margin, which would not have caught it |
| D2 | landings the forecast only just makes | closed | cost two seconds more, in routes and in a move's choice | loop-build | agent-pick. Rejected: forbidding them, since some levels have no other way |
| D3 | what an orb is worth to a bot | closed | 2.75 seconds of travel (was 2) | loop-build | agent-pick on tuning seeds. 3.5 cost Floating Garden a sixth of its fighting |
| D4 | the gap between Easy and Normal | open | narrower: Normal wins 60 to 29, was 69 to 22 | loop-check | making Easy fight worse would bring it near the damage bar; tuning by feel is the owner's (lobby-computers D8) |

## ball-wedge — claude/ball-wedge

A blob held between two balls with its headbutt spent can jump out (found by the bot soak).

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | when two objects carry a blob together | closed | the line between the two contact normals passes under the blob, and it is leaving neither | orchestrator (owner never-stuck) | extends ball-standing D2, the one resting rule. In a sweep of 42 gaps between balls of 16 to 32 units radius, 11 held a blob with no way out; now none. Rejected: a lower limit for one ball, which would let a blob jump off a ball it leans on |
| D2 | a ball against a wall or a floor edge | closed | nothing added | loop-build | in 78 positions the blob always had ground or a wall jump |

## bot-levels — claude/bot-levels

Computer players find their way on every built-in level. Tree Grove, Piston Works and Bomb Meadow open to them; Bobsled Run (falls) and Crystal Gap (orbs on Easy) still miss the bar.

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | how a bot finds its way | closed | a route map: places to stand, linked by forecasts of the bot's own moves; replaces bot-brain D4 | loop-plan | clear-winner: the soak showed the crow's flight as the shared cause on four levels. Rejected: notes for bots in level files (new levels would need them), a rule per level |
| D2 | where the map lives | closed | its own feature `way-finding`, one map per terrain grid in a `WeakMap`, a fixed number of forecasts per sim step for all bots | loop-plan | clear-winner over a map in the bot's memory: that is plain values and per bot |
| D3 | bots on a survival round | closed | fight as on any round; the move choice reads where and when each bomb goes off | orchestrator review | the last blob standing wins, so a knockout is good play. Rejected: avoiding fights to survive longer (built first, then undone) |
| D4 | what "well enough" is | closed | met at each skill of the lobby (first set at 0.7), per round of 2 bots: damage ≥ 26, weapon pickups ≥ 12 (without weapons: orb points ≥ 7), falls + crushes ≤ 2, none stuck, ≤ 1 lost in 12 rounds. Survival: far fewer hearts lost to bombs than a bot that ignores them, and it lasts when nobody attacks | loop-plan | half of the weaker of Floating Garden and Slush Bowl; a survival level is about dodging, not about how long a fight lasts |
| D5 | keeping the worst step low | closed | a choice is spread over four sim steps, bots on the ground take turns; work counted in forecasts | orchestrator review | three bots on Piston Works: worst step 8.2 → 2.4 ms (old brain 2.3). Rejected: a time budget, which would break replays |

## lobby-computers — claude/lobby-computers

Computer players in the lobby (owner picks from the options page "Computer player options", 2026-12-23).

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

## crouch-and-freeze-credit — claude/crouch-and-freeze-credit

Crouching blocks rockets, and a freeze earns the knockout.

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | does crouching block blasts | closed | yes, a crouching blob loses no heart to rockets and homing missiles; push and roll stay. Bombs from the sky still hurt it | owner, 2026-12-23 | the crouch already halved blast damage on paper, but the roll ended it before the damage was counted. Sky bombs are marked `ignoresCrouch` on the attack, not checked by level or mode: else crouching on the stone core would last forever |
| D2 | is a freeze or a shove a "hit" for credit (fair-credit-respawns O1) | closed | a freeze counts, a shove doesn't: the last player who hit or froze the blob gets the credit | owner, 2026-12-23 | the ray that completed the block gets it; the window counts from when the blob is free again; a later hit takes it over. A shove is a push that is no hit: chill or spray push, a bump, a push during spawn protection |
| D3 | a hit the crouch blocked, then a fall | closed | counts for the attacker, as before this lap | orchestrator review | it is an attack, not a shove; else crouching at an edge would also cost the attacker the knockout. Rejected: no credit without damage (built first, then undone) |
| D4 | when the crouch bubble goes | closed | the latest hit decides: one that ignores the crouch takes the bubble away; being on fire still shows it | loop-build | crouching at the end of a burn skips its second chunk (fire-burn D10), so the bubble is true while burning |

## ball-standing — claude/ball-standing

A blob resting on a ball can jump off it (found by the bot soak).

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | what standing on a physics object means | closed | jump grace only; `grounded` stays false | loop-plan | clear-winner. As a kart's rider (kart K8), and an object is never terrain to a blob (physics-objects D2). Setting `grounded` would run the terrain walk on a ball and bring crouch, landings and headbutt recharge with it |
| D2 | when a blob rests on one | closed | the object is under it (contact normal within about 53° of straight down) and it is not moving off it | loop-plan | clear-winner: a side bump, a ball from above and a bounce stay as they were |
| D3 | does the jump push the ball down | closed | no | loop-plan | the contact code gives no such push; adding one would change how balls feel |

## bot-brain — claude/bot-brain

A computer player that gives normal `PlayerInput`, and a headless soak runner that tables balance and trouble. Not reachable in the game.

| id  | topic | status | choice | source | notes |
| --- | ----- | ------ | ------ | ------ | ----- |
| D1 | how a bot feeds input | closed | the bot returns the shared `PlayerInput`; no new input type | loop-refine | clear-winner. The director's `BotInput` is a partial for scripts and stays with it; both end as `PlayerInput` into `stepGame` |
| D2 | what the brain may read | closed | `BotView`: the slices it needs, typed from their own features; `GameState` fits it as is | loop-refine | clear-winner over importing `GameState` from match: match can use bots later without an import cycle |
| D3 | where the runner lives | closed | its own feature `bot-soak`, started by `scripts/bot-soak.mjs` through Vite's SSR loader | loop-refine | clear-winner over a Vitest file (would join the default suite) and over a third-party TS runner (new package) |
| D4 | movement | superseded by bot-levels D1 | local rules: probe the ground ahead, simulate the jump arc, no pathfinder | loop-refine | asked for by the task |
| D5 | skill | closed | one number 0–1, linear between an easy and a hard profile | loop-refine | clear-winner over named levels: a later lap can name points on it |
| D6 | what a bot sees | closed | decisions use a snapshot of the opponents that is one reaction delay old; its own body and the ground are always fresh | loop-refine | agent-pick. A person feels their own blob at once but reacts late to others |
| D7 | bots per round in the soak | closed | 2 by default, `--bots` 2–4 | loop-refine | agent-pick: "bot versus bot" |
| D8 | does a bot respawn on purpose | closed | never | loop-build | agent-pick: holding respawn would hide the stuck states the soak looks for |
| D9 | survival in the report | closed | its own attack table | loop-plan | clear-winner: survival scores seconds, not orbs and knockouts |
| D10 | stuck or lost | closed | two findings: hardly moves (game) and moves but gets nowhere (bot) | loop-build | clear-winner: one list mixed game findings with the bot's way-finding |

## fire-frame-perf — claude/fire-frame-perf

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | What to fix of the burn-out batch and the Fire sync | closed | The batch's field upkeep: a ready-made window, nearest sample first, that stops when nothing better can follow | loop-plan | clear-winner: 14 of a 44 ms worst frame in one function; every part of the Fire sync peaks lower. Same results byte for byte. Lost: re-measuring each air sample once per batch instead of once per chunk (the order of the writes changes the field) |

## terrain-tile-perf — claude/terrain-tile-perf

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | Tiles redrawn without need | closed | The grid keeps, per dirty chunk, the box of its changed samples | loop-plan | clear-winner: 43 % of redrawn tiles read no changed sample. Lost: shifting the tiles to start at sample 0 (every tile would then read into chunks on both sides instead of one) |
| D2 | Cost of one march | closed | Read each sample's field value once per march; build corner points only where the edge runs | loop-plan | clear-winner: the same numbers from a quarter of the reads. Lost: spreading a batch's tiles over several frames (burnt ground would vanish piece by piece: a look change, owner's choice) |

## perf-benchmark — claude/perf-benchmark

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | Which cost to fix first | closed | Frost, drawn in the terrain's surface tiles | loop-plan | clear-winner: 25 of a 29 ms median frame with two freeze rays. Lost: spreading the burn-out beat (a hitch, not every frame; next lap) |
| D2 | Third tiled layer over the terrain | closed | Fire's tile bookkeeping moved to the arena as `overlayTiles` / `redrawStaleTiles`; fire and frost use it | loop-plan | clear-winner: code-style F2 forbids a third copy |
| D3 | How to time each view sync | closed | The bench adds its probes while Vite loads the modules | loop-plan | clear-winner: no measuring code in the game. Lost: a timer argument through `renderGame` |
| D4 | Where the bench lives | closed | `scripts/`, run by `pnpm perf:bench` | loop-plan | clear-winner: outside the default suite with no protected config change. Lost: a Vitest file with a new config |
| D5 | How runs are combined | closed | Per frame the cheapest of 2 runs, whole, after a warm-up; a difference in counts is an error | loop-build | agent-pick: filters machine noise, and most GC pauses with it. Lost: least time per part (adds up to a frame no run had) |

## teaching-bubbles — claude/teaching-bubbles

Players learn the moves while playing: key bubbles over their own blob, in place of the controls hint line.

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

## fair-credit-respawns — claude/fair-credit-respawns

Kill credit for ground fire, credit that survives a stray hit, respawns over ground, and a new bomb pattern every round. Whether a freeze or a shove earns credit is left to the owner.

| id  | topic | status | choice | source | notes |
| --- | ----- | ------ | ------ | ------ | ----- |
| D1 | who a ground fire belongs to | closed | whoever lit the sample the fire spread from, kept per sample; where two fires meet, the one that gets there first | loop-refine | clear-winner: follows the front's own rule. Rejected: one owner per fire (two fires merge), nearest torch user (a guess) |
| D2 | which hits replace the recorded attacker | closed | only a hit by another player; an uncredited or own hit keeps the earlier one and its time | loop-refine | clear-winner from the vision (§ Falling off the map: "the last player who hit them"). The window still runs from that player's hit |
| D3 | a kill by an ownerless blast or fire | closed | stays uncredited, also inside the window | loop-refine | recorded: combat README (owner, v0.45.0, bomb-survival-level D5); only falls, crushes and self-respawns read the window |
| D4 | what "ground below" means | closed | something solid (terrain or a moving part's position now) straight below the middle of the spawn, down to the level's bottom | loop-refine | clear-winner. Rejected: any sample under the body's width (a crumb at the edge would count) |
| D5 | no open spawn has ground | closed | the spawn(s) with the shortest sideways way to remaining terrain (moving parts left out), so the player can steer to it; with no ground left at all, every open spawn as before | loop-refine | agent-pick: keeps the GDD § 6 predefined points. Rejected: farthest from opponents over a hole (a free death), a new point above the ground (not a predefined spawn) |
| D6 | bomb seed | closed | level id plus a round seed; the game draws a random one per round, the sim defaults to 0 (the pattern before this lap) | loop-refine | supersedes bomb-survival-level D11's "seeded by the level id" (loop-plan pick), asked for by the orchestrator. Rejected: a rematch counter (the first round would always repeat) |

## round-flow — claude/round-flow

A round starts on purpose with a safe "Ready… GO!", and ends with the wins so far and a level choice.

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

## match-robustness — claude/match-robustness

A match survives thrown errors, many rematches, a hidden tab and a lost WebGL context.

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | Way back after repeated errors | closed | Open the pause menu; Resume tries again, Main menu leaves | loop-refine | clear-winner; rejected: going to the lobby without asking (drops a round that may recover) |
| D2 | What counts as repeated | closed | 30 failed frames without 60 good frames in a row between them | loop-refine | agent-pick; about half a second at 60 fps, and an error every other frame still counts |
| D3 | Hidden tab on the round-result screen | closed | Pause opens there too | loop-refine | clear-winner; pause D5, one rule everywhere |
| D4 | Coming back to the tab | closed | The menu stays open until a player resumes | loop-refine | clear-winner; nobody is hit while still sitting down |
| D5 | Lobby music while hidden | closed | Holds, and continues when the tab is visible | loop-refine | agent-pick; "quiet the music while hidden" read for both screens |
| D6 | Restoring baked textures | closed | Build the backdrop again in place with the last frame's position | loop-refine | clear-winner; rejected: canvas-baked copies (memory, different edges) |

## bomb-survival-level — claude/bomb-survival-level

Bomb survival, first slice: the meadow level Bomb Meadow (`data-mode="survival"`), bombs in waves, 3 lives each, last blob standing wins on seconds survived.

| id  | topic | status | choice | source | notes |
| --- | ----- | ------ | ------ | ------ | ----- |
| D1 | first world | closed | meadow (default sunny theme of Start Arena); plain bombs stay theme-neutral | loop-refine (asked) | snowy peaks / lava cave fit frost / fire bombs in later laps |
| D2 | co-op or competitive | closed | competitive | loop-refine (owner) | |
| D3 | lap shape | closed | one lap, one built-in level | loop-refine (owner) | |
| D4 | lives and winner | closed | per-player lives, out for the round when spent; last blob standing ends the round; ranked by seconds survived | loop-refine (clear-winner) | rejected: shared pool (co-op), timed kill scoring (that is versus) |
| D5 | bomb roster in lap 1 | closed | one plain bomb on combat's `explode` (rocket-sized); fire / frost / cluster reuse torch and freeze-ray effects in lap 2 | loop-refine (clear-winner) | |
| D6 | difficulty ramp | closed | the bomb rate rises over the round; shape picked on the options page | loop-refine (clear-winner) | |
| D7 | level-prompt rule vs deferral | closed | the level file carries `data-mode` and LEVEL_FORMAT documents it; kit / prompt / builder teaching is a later lap | loop-refine | conflict with vision § Levels, resolved by the owner's explicit deferral |
| D8 | fighting in survival | closed | full versus kit; the level's `data-weapons` decides the weapons | loop-refine (asked) | |
| D9 | look | closed | 1A candy bomb + shrinking landing ring; 2A 30 s waves with a "Wave N!" banner and 3 s calm; 3B "×N" lives badge, seconds replace the score | loop-refine (options page) | |
| D10 | lives per player | closed | 3, each a full health bar | loop-refine (clear-winner) | rejected 1 (too short with rockets), 5 (drags) |
| D11 | where bombs come from | closed | above the level bounds across their width, seeded by the level id; they go off on terrain and blobs | loop-plan (clear-winner) | rejected: drop points, a new `bomb-sky` role now |
| D12 | wave-start sound | closed | the existing `round-start` take until a sounds options page | loop-plan (clear-winner) | the bomb whistle waits for the same page |
| D13 | which deaths cost a life | closed | every elimination, `self` and `crush` included | loop-plan (clear-winner) | a free self-respawn would be an escape |
| D14 | joining mid-round | closed | a late joiner gets the fewest lives any standing player has | loop-plan (clear-winner) | |
| D15 | music in survival | closed | match loop; the final piece from its top once the standing players have ≤ 2 lives left | loop-plan, refined in build | "two players left" fired at once in a 2-player round |

## crouch-sink — claude/crouch-sink

Crouch redesign: the jelly blob hides under its rigid helmet (sink + settle, low), and the crouched hurt box comes down with it.

| id  | topic | status | choice | source | notes |
| --- | ----- | ------ | ------ | ------ | ----- |
| D1 | Crouch look | closed | "Sink + settle, low": rigid helmet, the blob's top shortens into the dome, jelly bulge under the rim (94 % area), drop onto and spread over the ground, settle wobble, breathing, hop on stand-up | loop-refine (asked, 4 option rounds) | owner rejected rounds 1 (shell variants) and 3 (foot variants): "nothing spills through the helmet", "sink lower, really cover a bit of the ground" |
| D2 | Feet while crouched | closed | vanish (shrink away in the first 60 ms) | loop-refine (asked) | "The feet can just disappear." |
| D3 | Gloss while crouched | closed | body gloss slides left onto the bulge's upper-left arc, along it | loop-refine (asked) | owner: "reflects the sky from that arc" |
| D4 | Hurt box while crouched | closed | moves down with the helmet: top at `hurtHeightScale` (0.6) × height; weapons fire from the lowered helmet | loop-refine (asked) | owner: "hitbox should also move down" |
| D5 | Helmet glint | closed | reshape a little so it stays well inside the dome | loop-refine (asked) | owner: "it spills off the helmet" |
| D6 | Sky-drop pickups | closed | keep the full body box this lap | loop-plan (clear-winner) | pickups are another thread's area; follow-up task |
| D7 | player feature file budget (services 10/10) | closed | waiver (`featureBudgets.config.cjs` overrides.player, 12 per layer) + follow-up task: move the blob drawing into its own feature | loop-plan (asked) | plan-review A1 |

## ice-frozen-blobs — claude/ice-frozen-blobs

Ice lap 2: what the freeze ray does to a blob (the ice block), its ways out, and fire on a frozen blob.

| id  | topic | status | choice | source | notes |
| --- | ----- | ------ | ------ | ------ | ----- |
| D1  | What the freeze ray does to a blob | closed | "Ice block": frozen solid 2.5 s, no control, a puck anyone can shove; 3 jump presses crack it open; a dive shatters it as a normal hit; a crouching blob takes twice as long to freeze; no damage. 0.5 s in the ray first; ice and fire cancel on a blob; frozen ground alone never freezes a blob | owner, 2026-11-18, via the orchestrator, options page https://claude.ai/artifact/JL35sUTupqc3HhsGZykgu9 | Not taken: "Cold feet" (recommended: control kept, no grip), "Brittle shell" (next hit +1 chunk). The pick takes control away, unlike the burning blob (fire-burn D3) |
| D2  | Sounds | closed | Placeholders: freeze, crack (softer) and shatter play `clink`; a melt plays fire's douse cue; the moments are in GAME_JUICE | orchestrator, 2026-11-18 | The element-sounds thread adds the real sounds |
| D3  | Chill | closed | Beam time adds up per blob (half speed crouching) and runs back down out of the beam; a diving or spawn-protected blob gathers none; 0.5 s grace after a block ends | loop-refine | Rejected: chill kept forever |
| D4  | How the block slides | closed | The controller's existing `steerScale` (0.15) and `jumpLocked`, written after the dive step; the roll ends at the freeze | loop-plan | Rejected: a new `gripScale` field; the roll's ball physics. Limit: no sliding down a slope by itself |
| D5  | What breaks the block | closed | Any `playerHit` on it that step, the third jump press, the timer, fire; a jump held at the freeze is no press | loop-refine | |
| D6  | Fire and ice on a blob | closed | The match cancels them in the step a blob has both: fire's `douseBlob` and the ice off | loop-plan | Neither feature imports the other. Known: fire's catch pop and cue play for that step |
| D7  | No control | closed | A frozen blob's inputs are emptied for the controller, combat and the dive; pause still works | loop-refine | |
| D8  | Look and starting values | closed | The options page's block (glossy cube, pinprick pupils, cracks, shards, steam; forms while the chill builds); `ice.blob`: freeze 0.5 s, crouch × 0.5, frozen 2.5 s, 3 cracks, grip 0.15, grace 0.5 s, moments 0.5 s | owner pick (D1) + agent-pick for the numbers | |

## jumps-and-recoil — claude/jumps-and-recoil

Slower jumps (more hang time at the same heights) and rocket recoil, from owner feedback round 2 § 3.

| id  | topic             | status | choice                                                                                  | source      | notes                                                                                                                                                                                                                              |
| --- | ----------------- | ------ | --------------------------------------------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | How to slow jumps | closed | Gravity 2200 → 1400; gravity-coupled vertical speeds × √(1400/2200) ≈ 0.8               | loop-refine | Alternatives: lower gravity only (jumps and rocket jumps get much higher, breaks level heights); per-jump gravity scaling / apex hang (extra mechanism). Same heights, ~25 % more air time: apex 0.48 s → 0.6 s                    |
| D2  | Recoil shape      | closed | Instant velocity change opposite the aim (`combat.rocket.recoil`), on ground and in air | loop-refine | Alternatives: air-only recoil (special case), recoil only on the horizontal axis (loses down-shot hover). Stacks with a rocket jump's blast, so standing rocket jumps get higher (accepted: the owner asked for tactical movement) |
| D3  | Tumble threshold  | closed | Unchanged (800)                                                                         | loop-refine | Blast impulse drops to 1080, so only blasts within ~26 % of the radius tumble (was ~41 %); scaling the threshold too would make glancing dive hits tumble. Tune on preview                                                         |

## game-orchestration — claude/affectionate-ramanujan-np2wwq

Orchestrator calls for the game run (run tag `run:bompers-game-1`): engine, design direction, level files and the owner's delegation of architecture calls.

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | Engine | closed | PixiJS v8 renders; the simulation is our own pure-TS fixed-step code, no physics engine | orchestrator | Under the owner's "make your own call against the GDD". Rejected: Phaser 4 (logic bound to scenes, hard to test headless), PixiJS + Rapier2D (1.3 MB WASM, fights platformer feel), matter-js (unmaintained). Details: DOC_APP_VISION.md § Engine |
| D2 | Visual direction | closed | A · Gumdrop Pop (ink outlines, candy palette, toy-pop audio) plus a flat contact shadow borrowed from C | orchestrator | Readability of 4 players in explosions at any zoom, LocoRoco/Fall Guys feel, cheapest to draw. Rejected: B Afterglow (bloom drowns players, filter cost), C Soft Clay (calmest, least chaotic) |
| D3 | Level files | closed | One self-contained HTML file with inline SVG; content referenced by catalog ID; internal LevelDefinition seam; kit generated from the code catalog with a CI drift check | owner + orchestrator | Owner asked for files any AI agent can write and any browser can show. Rejected: JSON (not viewable), a custom binary or Tiled format (agents can't write or preview it reliably) |
| D4 | Architecture authority | closed | The owner delegates repo-architecture and protected-file calls (e.g. `projectStructure.config.cjs`) to the orchestrator, which decides with the relevant skills and records each call | owner | 2026-11-14, in chat. First use: whitelist `public/level-kit/v*/` for the level kit |
| D5 | Built-in levels home | closed | Built-in levels ship as real level files in `public/levels/*.html` (served at /levels/...) and the game fetches its default level | orchestrator | They double as viewable examples for anyone writing levels with an AI agent. Rejected: TS level objects (not viewable or importable as files), `src/` raw imports (not served) |
| D6 | Level code split | closed | `features/level` holds the domain model and normalisation; `features/level-file` holds HTML/SVG parsing, migrations and import UI; `features/content-catalog` holds the registry | orchestrator | One bounded concept each; file I/O can change without touching the model |

## ci-cost — claude/epic-babbage-2wjwwf

CI cost cuts: related tests per PR with a weekly full run, no duplicate CI after merge, one release job, job timeouts, and fewer orchestrator branch updates.

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | Job timeouts | closed | `pr-title` 5 min, `test` 30 min (90 on the weekly or manual full run), release 10, promote 10 | owner | A hung job otherwise bills up to GitHub's 6-hour cap |
| D2 | `pr-title` on description edits | closed | Keep running it on every `edited` event | loop-build | constraint: a skipped required check counts as passed, so skipping it when only the description changed would let a bad title pass after a body edit. Rejected: skip unless the title changed (owner had approved; dropped for this reason) |
| D3 | CI on push to `main` | closed | Removed; push CI runs on `develop` only | owner | Model C reaches `main` through a PR that already passed; A/B through promote's fast-forward of a tested `develop`. Neither `main` ruleset requires a push run |
| D4 | Release Please cost | closed | One job instead of four; release PRs run only `validate-version-sync` | owner | Release PRs change only the version, CHANGELOG and manifest. Trade-off: the mode-reading step now runs with the release job's write permissions |
| D5 | Orchestrator branch updates | closed | Update a branch from `main` only when it is next to merge, its thread needs the merged change, or GitHub reports a conflict | owner | Each push re-runs that PR's CI; `main` does not require up-to-date branches. Rejected: update every open branch after each merge |
| D6 | CI test scope | closed | PRs and `develop` pushes run Vitest through the pre-commit classifier on the branch diff (`test-staged.cjs --base`); changed files with no related tests pass; the full suite runs weekly (Mon 03:17 UTC), on a manual run, and when the classifier says full; a failed weekly run opens an issue | owner | Reuses the existing classifier instead of a second rule set. Known risk: a break outside the import graph (fixtures, env, dynamic imports) is found up to a week late, and under Model C every merge already deploys production. Rejected: full suite on every PR (cost grows with the app) |
| D7 | Related-tests command | closed | `vitest related --run <paths>` replaces `vitest run related <paths>` | loop-check | Verdict: code wrong, test followed it. Vitest 4 printed `filter: related, …` and found no tests, so pre-commit "related" always fell back to the full suite; the fixed form ran the 2 matching test files |

## thread-titles — claude/brave-carson-hypgtm

`loop-orchestrate` titles each thread with its goal and shows state only while it waits on another thread; titles update on actions, not timers (summary row: orchestrator-parallel-laps D16).

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | Who renames | closed | The orchestrator only; threads are briefed never to rename | loop-refine | clear-winner: one writer avoids races. Rejected: threads rename themselves |
| D2 | Machine record of the blocker | closed | A `waits-on:<lap-slug>` tag per blocker on the waiting session; the title is for the owner | loop-refine | clear-winner: survives restarts and multiple blockers, matches orchestrator-parallel-laps D12 (sessions are the record). Rejected: blocker only in title text |
| D3 | Wake-up channel | closed | Superseded by D11: no timed check-in. Never a PR watch by the orchestrator | loop-refine | constraint: a PR has one watcher, and the thread already watches its own |
| D4 | D10 premise | closed | Child sessions can message the orchestrator; D10's choice stands, its note is corrected | live test | Verified: child → parent `send_message` delivered |
| D5 | Set and clear are atomic | closed | Pause/continue message, tag and title change together in one action | loop-refine | clear-winner: the owner's stale-title bug came from a restore with no trigger |
| D6 | Status line | closed | Add a `Held: <task> (waits on <task>)` slot | loop-refine | clear-winner: the Briefs step can hold a thread and the line had no slot for it |
| D7 | Restart | closed | Step 1 (Orient) runs the check-in once | loop-refine | clear-winner: rebuilds titles after an orchestrator restart |
| D8 | Title format | closed | Goal first: `⏸ <goal> · waits on <blocker goal>` | owner | Rejected: blocker first (truncation hides which thread waits); `Thread:` prefix (costs width); blocker only in the status line |
| D9 | Goal text source | closed | The task's backlog title, as-is | owner | Rejected: orchestrator-written short outcome; thread's Building line after refine; a backlog rule for short titles |
| D10 | How a waiting state starts | closed | The thread reports needing another thread's result, or the orchestrator holds it after the overlap re-check | owner | Rejected: thread-report only; orchestrator only; never pause (split the remainder into a queued task) |
| D11 | What updates titles | closed | Actions only, no timed check-in: the orchestrator's own merge or Drop; the blocker thread messaging `merged` / `closed` when its PR event arrives (owner merged on GitHub); the platform's failed-child notice; one sweep in step 1 on restart | owner | Rejected: 30 or 10 min check-ins; asking the owner at once on stall |
| D14 | Merged on GitHub without the orchestrator | closed | The thread's `merged` message makes the orchestrator archive it and clear its waiters | loop-refine | clear-winner: owner's first ask (merged threads are just archived) plus D11's wiring |
| D12 | Blocker dropped | closed | The orchestrator re-checks the waiting thread's brief: continue if it doesn't need the dropped change, else re-scope; asks the owner only if neither works | owner | Rejected: ask every time; just continue; drop waiters together |
| D13 | Thread permission to message back | closed | Out of scope: which actions need approval is a Claude setting, never written into a skill | owner | Removed the permission lines from the skill and D17 |

## orchestrator-parallel-laps — claude/friendly-hypatia-d631ig

An optional orchestrator skill (`loop-orchestrate`) runs several laps at once in separate sessions, owns the backlog, and merges each thread's PR after the owner's Pass. Without it the single-lap loop is unchanged.

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | D45 conflict (one lap in build at a time) | closed | Amend: one lap per thread; the orchestrator sets how many run at once. Without the orchestrator, D45 stands | loop-refine | owner-directed: the request is "complete many tasks at once". Rejected: keep D45 and only parallelize planning |
| D2 | When the orchestrator runs | closed | Router offers it at Stop 1 when two or more independent tasks are ready; one task, or a task the owner names alone, runs the plain loop | loop-refine | owner (asked after clear-winner). Rejected: only when asked; automatic; always the front door |
| D3 | Who writes task state | closed | The orchestrator, when it runs; threads never edit `app-tasks.json` | loop-refine | clear-winner: parallel PRs editing the same JSON conflict; one writer avoids it |
| D4 | Owner contact | closed | The owner talks only to the orchestrator; threads route stop-list questions through it, it batches them one at a time | loop-refine | clear-winner: matches "the orchestrator I interact with" |
| D6 | Stop 2 granularity | closed | One PR + preview per thread; the orchestrator verifies, sends one handoff listing every preview, merges each one the owner passes, resolving conflicts in order | owner | Keeps D44 (bounded cost per slice) and per-task Drop. Rejected: one combined PR per batch; no parallel build |
| D7 | Which stages lift to the orchestrator | closed | Backlog (catch-up, ranking, task status), the Stop 2 handoff and merging. Threads run refine → plan → build → check → PR | owner | Rejected: also lift refine; backlog only; no split (thin dispatcher) |
| D8 | Orchestrator duties (beyond the obvious) | closed | Yes: propose tasks from vision gaps (owner confirms new tasks); reorder the backlog without asking, reporting the change (amends skill-loop D14 while it runs); turn owner remarks into tasks; answer thread questions it can settle; pass info between threads; pause or re-scope drifting or overlapping threads; resolve merge conflicts itself; learn across threads (proposes rule/skill fixes, consent still asked); keep starting ready tasks while the owner is away. No: split vague tasks before dispatch (threads refine, D7); pick the thread count itself; a second diff review on top of the thread's loop-check | owner | multi-select. Supersedes the 'verify the PR against its brief' part of D6 |
| D9 | Thread cap | closed | No cap: every independent ready task starts at once; overlapping tasks still queue (edge rule) | owner | Rejected: default 3, owner sets per run, cap by waiting previews |
| D5 | Thread mechanism | closed | Separate sessions: each thread is its own session the owner can open and watch, pushing its own branch and PR (survives the orchestrator chat restarting). Name the role, not one product's tool | owner | Reopened from clear-winner 'mechanism-agnostic'. Rejected: subagents in worktrees, leave it to the surface, mix by size |
| D10 | Thread → orchestrator channel | closed | Surface-dependent: the skill says threads report questions and results; the model uses messages where the surface supports them, otherwise a channel it can read (branch, PR, transcript) | owner | Review hole 1: cloud child sessions can't message back. Rejected: park on branch + checks; read transcripts; reopen D5 (subagents) |
| D11 | How backlog changes land | closed | Before each Stop 2 handoff the orchestrator commits that task's archive plus pending backlog edits (reorders, new tasks) onto the thread's branch; merging stays the Pass. `in-progress` lives only in the status line during a run | owner | Review hole 2. Rejected: threads archive themselves; a standing backlog PR; state outside git |
| D12 | Finding a run after a restart | closed | Sessions are the record: thread sessions are tagged with the run and the lap slug and carry the orchestrator as parent; a fresh chat lists active sessions to see whether a run is in flight and rebuilds status from them plus open lap PRs. No run file | owner | Review hole 5. Verified: this surface can list sessions with tags and parent ids. Rejected: run file on a branch; ask on every restart; no resume |
| D13 | Overlap check timing | closed | Guess overlap from the task text at dispatch; re-check when each thread reports its brief edges, and hold or re-scope then | critical review | clear-winner: edges exist only after refine |
| D14 | Expected conflicts | closed | Append-only files every lap touches (`DOC_DECISION_LOG.md`, backlog JSON) conflict by design; the orchestrator resolves them at merge and does not treat them as overlap | critical review | clear-winner |
| D15 | Stop 1 restatement under the orchestrator | closed | Each thread's 'Building: X. Not: Y. Size: S.' line appears in the orchestrator's status until the owner has seen it | critical review | clear-winner: keeps skill-loop D43's cheap misunderstanding catch |
| D16 | Thread titles | closed | Title = the task's backlog title, no status while working. Waiting on another thread (the thread reports it, or the orchestrator holds it after the overlap re-check): `⏸ <goal> · waits on <blocker goal>` plus a `waits-on:<lap-slug>` tag per blocker, set with the pause message in one action; cleared the same way when every blocker is done. A dropped blocker makes the orchestrator re-check the waiter's brief. Titles update on actions only (orchestrator merge or Drop, a thread reporting its PR merged or closed, a failed-thread notice, one sweep on restart); merged or closed threads are archived. Only the orchestrator renames | owner + critical review | Detail: § thread-titles. Claude's blocked marker only covers waiting on the owner. Owner test: a title stayed stale because nothing triggered the restore. Verified live: renames hold across turns; a waiting thread showed as review-ready in the app. Rejected: blocker-first format; timed check-ins; a PR watch by the orchestrator (one watcher per PR); threads renaming themselves; blocker only in the title |
| D17 | D10 premise corrected | closed | Cloud child sessions can message the orchestrator (`send_message` to the parent); threads use it to report questions, results and needing another thread. | live test | Verified: a child session sent a message to its parent unprompted (whether it needs approval is a Claude setting, not a skill rule). D10's choice (surface-dependent channel) stands; only its note that children can't message back was wrong |

## app-identity-assets — claude/dreamy-brown-55sh7l

Onboarding's interface step renamed the app but left the template icon in place and shipped no share-preview tags. It now also covers the favicon, app icons, theme color and Open Graph tags.

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | Share-preview image (reopens harness-overview-page D11) | closed | A fork gets `og:image` and the other Open Graph tags when its origin is known, in the interface step after hosting; the template ships none | owner | D11 deferred it for want of an absolute URL; hosting now runs before the interface step, so the origin is known. A custom domain re-runs the tag step |
| D2 | Where the tags live | closed | Static in `index.html` | loop-refine | clear-winner: scrapers do not run JavaScript (the reason harness-overview-page D12 gave for static HTML). Rejected: React-hoisted tags |
| D3 | How the images are made | closed | Rendered once by the agent from the owner's logo or an approved monogram; no dependency, no script | loop-refine | clear-winner: precedent harness-overview-page D4 |
| D4 | Scope | closed | Icons, manifest, theme color, description, Open Graph and Twitter card. No sitemap, structured data or robots rules | owner | owner message: SEO is out of scope |

## merge-is-pass — claude/zen-volta-ycv0zp

The owner often merges a PR themselves instead of answering Stop 2 in chat. The skills only handled a Pass in chat, and lap-close-order D1 closed the lap in a commit just before the agent's merge, so an owner's merge left that commit with nowhere to land.

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | When the task is archived | closed | In `loop-ship`'s commit, so every PR is ready to merge as it stands; Change feedback tasks are archived by their own round's commit; on a Drop the task stays open on the default branch and is archived as dropped on the next lap's PR. The lap folder stays while the PR is open and the next `loop-backlog` catch-up removes it | owner | Supersedes lap-close-order D1 (archive and folder removal in a pre-merge commit at Pass). The folder can't go at ship time: the router and a Change round still read it |
| D2 | The owner's merge | closed | A lap PR merged with no verdict in chat (by the owner or auto-merge) is a Pass; the agent says in one line that it read the merge as a Pass | owner | Matches the git-workflow production row for Model C, which already lets the owner merge |
| D3 | Consent for rule and skill changes | closed | Asked as one yes/no in chat before commit; a Pass or a merge never approves them; a declined change becomes a backlog task | owner | Supersedes skill-loop D50's "Pass approves the changes the card lists": an owner who only tests and merges never sees the card |
| D4 | What the owner reads | closed | Only the chat: decisions happen in chat or by merging. The handoff is at most six short lines (preview, what to try, what checks couldn't cover, choices they'd notice); the PR body is the agents' record. A lap with an open question stays unmergeable (draft PR under C) until it is answered in chat | owner | Owner: "more text = lower odds the user will read all" |
| D5 | How owner decisions are asked | closed | Through the question tool (`AskUserQuestion` / `AskQuestion`), stated in the always-on `agent-behavior` rule; prose only where the tool is missing | owner | The tool was only named in `loop-refine/references/asking.md`, which other stages never load, so Stop 2, onboarding and protected-file consent asked in prose |
| D6 | PR body test plan | closed | Plain "Verified" / "Not verified" lists; no `- [ ]` task lists | owner | GitHub renders task lists as clickable boxes; the owner was ticking them blindly |

## lap-close-order — claude/zen-volta-ycv0zp

A fork merged its PR first and archived the task afterwards, so the archive had no PR left to land on. Reusing the merged branch then needed a force push (the repo didn't auto-delete merged branches), and the agent's own guard blocked it, which was correct.

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | When the lap is closed | superseded by merge-is-pass D1 | `loop-verdict` Pass archives the task and removes the lap folder in one commit on the lap branch, CI green, then merges. On a Drop, the archive rides the next lap's PR | owner | The old text listed the merge first and said "commit the archive before merging" afterwards; read top to bottom, it merged first |
| D2 | After the merge | closed | Nothing is committed to the merged branch. The next lap pushes with a plain push once the merged branch is deleted; never force-push or delete the remote branch as the agent: the owner deletes it, or a new branch name is used | owner | Force-push to restart a merged branch is blocked by the agent's own guard, and is a history rewrite on a shared ref |
| D3 | Auto-delete of merged branches | closed | The Model C branch workflow gate reads `delete_branch_on_merge`, `allow_squash_merge` and `allow_auto_merge` instead of only naming them | owner | The fork never ran onboarding, so auto-delete was off and its merged branch stayed |

## onboarding-first-lap — claude/zen-volta-ycv0zp

A fork's first session built a whole product lap before hosting existed, so the owner had no preview to test and got Cloudflare click paths written from memory. Onboarding now starts from the repo's state, a direct request runs the open hosting gates first, and the template no longer ships its own lap as in-progress.

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | When onboarding starts | closed | From the repo's state (`onboarding.md` § Still open on a fork: seeded Hosting task active, no PR with a Cloudflare preview comment, no matching Worker), routed by `loop-map`; setup phrases such as "initialize" also trigger it | owner | Rejected: trigger phrases only (the fork session said "initialize" and onboarding never ran); naming the template repo to tell fork from template (README and `origin` disagree, and the name changes on copy) |
| D2 | Direct request on a fork without hosting | closed | The request goes on top, but the open hosting gates run first; building without a preview needs the owner's say-so, recorded in the lap. Only the owner's own words name a task; "next" names none | owner | Amends skill-loop D26. The fork agent turned "volgende stap" into a request it wrote itself, which skipped the ranking that puts onboarding first (skill-loop D41) |
| D3 | Template lap leaking into forks | closed | The landed Google sign-in task (#29) is archived, so forks no longer inherit it as `in-progress` | owner | |
| D4 | Landed lap folders | closed | `loop-verdict` Pass removes `documentation/jobs/temp_job_<slug>/` in the archive commit; `loop-backlog` catch-up removes any landed leftover. The four landed folders (#26–#29) are removed | owner | `loop-ship` already moves the decisions into this log "so the lap folder can go", but no step removed it, so forks inherited finished laps and the router could read them as open laps |

## harness-overview-page — ccr-9236a832-dfo9sc

A designed, plain-language overview of the agent harness is published as an app route and shown to visitors through a welcome card on the home page, with its preview image at the top of the README.

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | Format of the public page | superseded by D12 | Static `public/harness.html` | loop-refine | first choice, reversed by the owner at Stop 2 |
| D2 | README image format | closed | PNG at `public/harness-overview.png` | loop-refine | clear-winner. Rejected: SVG (web fonts do not load as an image on GitHub), Mermaid (loses the design), inline HTML (GitHub strips it) |
| D3 | Fonts on the static page | closed | Google Fonts with system fallbacks | loop-refine | clear-winner: `index.html` already loads Google Fonts, so no new external service |
| D4 | PNG regeneration | closed | One-off screenshot, no script and no new dependency | loop-refine | clear-winner. A regen script would add Playwright to `package.json` (stop-list: new dependency), so it is deferred |
| D5 | Content ownership | closed | Hand-written snapshot labelled with the harness version | loop-refine | clear-winner. Rejected: generating it from the skill catalog (new tooling, protected skill files) |
| D6 | Recorded-decision conflicts | closed | None found | loop-refine | clear-winner. The app vision is still `DRAFT` |
| D7 | Where the live app shows the page | closed | Welcome card on the home page for signed-out and signed-in visitors, linking to `/harness.html` | owner | owner message: visitors on the preview URL and after first setup should see it. Rejected: redirecting `/` (Google sign-in returns there), an iframe, a React copy, a footer or profile-menu link |
| D8 | Home integration shape | closed | New feature `src/features/harness-overview/` (one card component and README, no barrel); `HomePage` renders it | loop-refine | clear-winner: pages stay thin; one bounded concept |
| D9 | How a fork removes it | closed | Delete the feature folder and its one line in `HomePage`; no config flag | loop-refine | clear-winner. Rejected: a flag (extra code, a third state). Carried by an onboarding task |
| D10 | README link target | closed | Image links to the PNG, not a live URL | loop-build | the live site answers `/harness.html` with the app's own page until this ships |
| D11 | Share-preview image | closed | No `og:image` | loop-build | needs an absolute URL; deferred until the production domain is final |
| D12 | Format of the overview (reopens D1) | closed | App route `/harness` built from kit components and theme tokens; `public/harness.html` removed | owner | Owner feedback at Stop 2: it should be part of the app and styled in the bronze theme, and expanding tokens was allowed. The static file was a parallel path outside the theme, tests and lint; its only gain was crawlers reading HTML without running JavaScript. Rejected: a Vite root page (needs a protected whitelist change), copied token values with a drift test. |
| D13 | Keeping the content true | closed | `harnessOverviewContent.test.ts` fails when `.agents/skills/` and the content disagree; no hand-written version label | loop-refine | clear-winner: replaces D5's accepted drift risk with a mechanical check |
| D14 | Tokens | closed | No new tokens; tints use opacity on existing tokens (`bg-primary/10`, `bg-secondary/10`) | loop-build | the existing bronze, verdigris, success and destructive tokens cover every role |
| D15 | Page head | closed | The page renders its own `<title>` and meta description (React 19 hoists them) | loop-build | no head library; share-preview images stay deferred |
| D16 | How the overview marks where the owner steps in | closed | Drop the 'Stop 1 / Stop 2' labels; a 'Your turn' badge (kit `Badge`, person icon) on the two highlighted cards, legend reads 'Where you step in' | owner | Owner feedback at Stop 2: the uppercase labels looked off. The card titles already speak to the reader and the highlight carries the meaning, but a text badge keeps the cue from depending on colour alone. No jargon for non-technical readers. |

## google-signin-return — claude/charming-wright-ey9twz

Google sign-in from a preview landed on production with "PKCE code verifier not found in storage". The auth logs showed the sign-in started on the preview origin, Supabase fell back to the Site URL because the bare-origin return address did not match the `/**` allow-list pattern, and production then failed with `bad_code_verifier`.

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | Root cause | closed | Return address did not match the allow-list, so Supabase redirected to the Site URL, where the stored code verifier does not exist | loop-refine | evidence: Supabase edge logs 2026-10-25 08:52 UTC (authorize with referer preview; token POST 400 with referer production) and `auth.users` (Google user created, `last_sign_in_at` empty) |
| D2 | Redirect address | closed | Send `<origin>/` so documented `<origin>/**` patterns match on every host | loop-refine | clear-winner. Rejected: asking every fork to list bare origins too (easy to forget; the Supabase docs do not confirm bare-origin matching) |
| D3 | Double exchange | closed | `handleCodeExchange` first checks for a signed-in session (waits for the library's own exchange) and exchanges itself only when there is none | loop-refine | clear-winner. Rejected: `detectSessionInUrl: false` (would also stop hash-based recovery links being picked up) |
| D4 | Anonymous sign-ins | closed | Out of this lap; queued as a task | loop-refine | auth permission model is an owner stop. Observed: Supabase refuses the app's anonymous sign-in on every visit (`anonymous_provider_disabled`) |

## error-capture — claude/charming-wright-ey9twz

Browser errors (uncaught errors, unhandled rejections, route-boundary errors) are sent to `error_logs` through `upsert_error_log()`: new feature `src/features/error-reporting/`.

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | Environment tag | closed | `VITE_APP_ENV` override, else dev server = `local`, else the Workers Builds branch (`WORKERS_CI_BRANCH`, defined as `__BUILD_BRANCH__`) not equal to `main` = `staging`, else `production` | loop-refine | clear-winner: needs no owner setting. Rejected: a build variable per environment (extra owner step), hostname matching (needs a configured production host) |
| D2 | What leaves the browser | closed | Emails, JWT-like tokens, Supabase keys and bearer credentials replaced; URL is origin + path only (OAuth callbacks carry codes in query and fragment) | loop-refine | clear-winner (`security.md`: no secrets or PII in logs) |
| D3 | Flood control | closed | Each hash once per page load; at most 20 sends per page load; the reporter never reports its own failures | loop-refine | clear-winner: complements the server-side 5000-cluster cap (signals-backend D5) |
| D4 | Boundary hook | closed | Pass `reportError` to the existing `QueryErrorBoundary` `onError` prop in `App.tsx` | loop-refine | clear-winner: no UI-kit change; `components/common` may not import features |
| D5 | Home | closed | New feature `error-reporting` (services + types) | loop-refine | clear-winner: its own bounded context |
| D6 | Local development | closed | Local errors are reported too, tagged `local` | loop-refine | clear-winner: the owner asked that local dev can read the logs |
| D7 | Vision | closed | `DOC_APP_VISION.md` is `DRAFT`: deferred | loop-refine | infrastructure lap; no product meaning changes |

## signals-backend — claude/charming-wright-ey9twz

First migration of the repo: `error_logs`, `app_feedback`, `bugs`, `upsert_error_log()` and RLS under `supabase/migrations/`, applied to the Supabase project (created as `plate-harness-staging`, now `bronze-plate-harness`, the only project: D10) and tested there.

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | Default for forks | closed | Forks get error logging and feedback by default | loop-refine | owner |
| D2 | Admin model | closed | Role claim in auth `app_metadata` (`admin` / `super-admin`, the app's existing role names); never `user_metadata` | loop-refine | owner; rejected: `app_admins` table |
| D3 | Table shapes | closed | The columns and statuses the signal adapter already reads and writes | loop-refine | clear-winner |
| D4 | Rollout path | closed | Repo file first; staging while the PR is open, production after merge | loop-refine | clear-winner (`database.md` § Staging first); superseded in part by D10: with one project the migration is tested on a scratch Postgres and applied when ready |
| D5 | Who may write error rows | closed | Anyone, including anon, only through the deduping `SECURITY DEFINER` function; size caps, 5000-cluster cap, 90-day retention | loop-refine | owner took the recommended option. Rejected: signed-in only, rate-limited Edge Function, hosted tracker. Supabase advisor warns about public SECURITY DEFINER; accepted. Per-visitor rate limits are impossible in Postgres alone |
| D6 | Who may write feedback rows | closed | Signed-in users insert their own rows only | loop-refine | clear-winner; rejected: anonymous feedback |
| D7 | Staging project | closed | Created `plate-harness-staging` (eu-west-1, free plan) through the Supabase connector | loop-refine | owner took the recommended option; uses the second free active-project slot; renamed by the owner to `bronze-plate-harness`, now the only project (D10) |
| D8 | `db:push-staging` script | closed | Not added; connector or CLI applies migrations; follow-up task decides | loop-plan | clear-winner: needs the Supabase CLI and project linking, unverifiable here |
| D9 | Staging history parity | closed | Staging reset once and the corrected migration applied as one history entry; repo file carries the recorded version | loop-build | the first apply exposed two advisor findings (initplan on the `auth.jwt()` call, missing FK index) that a local mock cannot show |
| D10 | One project vs two | closed | One Supabase project (`bronze-plate-harness`, ref `oqbzkenmrycpyabiemuo`, the project formerly named `plate-harness-staging`) shared by local dev, previews and production while the app has no real users; isolate staging (Branching staging branch, or a second project) before real users arrive | loop-refine | owner: staging and production should not be separate projects; after reading the Branching docs the owner chose to stay on the Free plan. Supersedes the two-project requirement from #5 (`DOC_CLOUDFLARE_WORKERS.md` § Staging backend, `database.md` § Environments and migrations, `cloud-functions.md`, onboarding tables). Branching: not on the Free plan (Pro and above, usage-priced per branch-hour), a branch is its own instance with its own URL and keys. Rejected: keep two projects (#5), one project forever with the two-project text deleted, Branching now (paid) |

## onboarding-requirements — claude/charming-wright-ey9twz

Onboarding gates and seeded setup tasks state requirements (end state, why, verification, who acts) instead of vendor click paths; staging Supabase project added as a requirement; signals epic queued as four backlog tasks.

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | Protected-file edits | closed | Owner approved editing `loop-backlog/references/onboarding.md` and `src/config/app-tasks.json` only | loop-refine | asked; owner "ok" |
| D2 | Setup guidance style | closed | Requirements (end state, why, verification, who acts), never vendor click paths | loop-refine | vendor UIs and CLIs change with app versions; folded into `onboarding.md` § Core behavior |
| D3 | Signals epic default | closed | Forks get error logging and feedback by default | loop-refine | recorded in the four follow-up backlog tasks |
| D4 | Admin model for signals | closed | Role claim in auth `app_metadata` (never `user_metadata`); admins and local dev may read | loop-refine | applies to the signals-backend task; rejected: `app_admins` table (agent's recommendation, owner chose the claim) |

## loop-evals — claude/peaceful-ride-b7sicx

Runnable eval fixtures (`place-files.sh`), runner (`meta-write-skill/scripts/run-evals.sh`, `eval-scaffold.sh`, `eval-packs.py`), and 15-case comparison (`a920c0d` v0.42.0 baseline vs `559cd60` new loop skills, `composer-2.5`).

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | Grading traces vs workspace | closed | Grade from full trace + workspace diff (`eval-packs.py` or subagent transcript + git state), not a truncated judge summary | loop-evals | `claude plugin eval` built-in judge sees a truncated trace; `eval-packs.py` builds full grading packs. |
| D2 | Baseline vs new-skill pass rates | closed | New loop skills pass 45/45 graders (100% across all 15 cases); v0.42.0 baseline passes 39/45 (86.7%, 12/15 cases fully green) | loop-evals | Baseline misses: `loop-plan/m-plan-includes-foundation-cleanup` (stops for user before `review-dev-plan`), `loop-plan/xs-plan-writes-failing-test-first` (writes `DEVELOPMENT_PLAN.md` instead of `BRIEF.md` § Plan and defers red test), `loop-verdict/handoff-card-lists-decisions-and-rule-changes` (emits If SUCCESS/FAILURE prose without a single Pass/Change/Drop question). Zero regressions in the new skills. |
| D3 | Second run on Sonnet | closed | Same 15 cases, one run each on `claude-sonnet-5-5` (`a920c0d` vs `f30a74c`), graded by Haiku from grading packs. Behavior graders: new 33/41, v0.42.0 22/41. Format graders (output formats only the new loop defines: `Next:` line, `Building: … Not: … Size: …`, `[Challenge:` option, plan footer) reported apart: new 4/5, v0.42.0 1/5. No regression | loop-evals | Re-runs of the disputed cases did not repeat the new version's `direct-request-goes-on-top` miss. `new-dependency-asks-owner` (builds without the package, so no stop) and `overrun-outside-edges-stops` (asks, writes nothing yet) fail by grader expectation, not skill behavior. The `m-plan` "no Review contract" miss came from packs cutting file writes at 1,500 characters. Re-runs were cut short by a usage limit. |
| D4 | Harness fixes from the second run | closed | Grading packs keep up to 8,000 characters per file write; the two `loop-verdict` fixtures carry a finished build (all phases done, export service and test) so the agent reaches the Stop 2 question instead of asking to finish the build | loop-evals | No skill changes: neither run shows a behavior the new skills lost. |

## skill-loop — claude/peaceful-ride-b7sicx

Rework of v0.42.0's 37 skills into one product-owner loop of 21 (`router`, `loop-*`, `spec-*`, `meta-*`). Design record (map, catalog, phase plan): `documentation/jobs/temp_job_skill_loop/` at commit `d45f0ff`.

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | Instruction taxonomy | closed | Three kinds: rules, loop stages, specialists | grill-me | Rules = always-on coding fundamentals and corrections. Loop stages = one product-owner loop. Specialists = invoked by stages when needed, never the user's entry point. Rejected: two kinds (fold specialists away), three with direct entry, corrections moved into skills. **Amended by D57.** |
| D2 | Product owner stops in the loop | closed | Two planned stops: (1) direction + short scope-edge grill, (2) test the shipped update and pick the next direction. Everything between runs autonomously (plan-grill-auto style). | grill-me | Stop 2 timing amended by D11. Rejected: plan sign-off stop, risk-scaled stops, backlog-driven steering. |
| D3 | Conflict escalation | closed | Unplanned stop: when a new choice counters an earlier choice, the agent must flag it, propose resolutions, and the PO picks. Flagging conflicts is the agent's job. | grill-me | User-added. Product owner's most important role in the loop. Scope of "earlier choice" → D4. |
| D4 | What counts as an "earlier choice" for D3 | closed | Mainly recorded product decisions (DECISIONS ledger + app vision). Self-resolved conflict handling (layer-consistency, name-the-mechanism, rule compliance) stays and is not exempted. | grill-me | User: recorded decisions are less churn to work through. Rejected: every rule clash stops. |
| D5 | Durable home for product decisions | closed | One durable `documentation/DOC_PRODUCT_DECISIONS.md`; closed job rows are promoted there on landing; the loop's conflict check reads it. | grill-me | New permanent DOC_ file approved by PO via this answer. Rejected: vision-doc section, keep job folders, git-history-only. **Amended/superseded by D48.** |
| D6 | `feature` mandatory stops vs D2 | closed | Drop the mandatory stops. All between-stop decisions follow the plan-grill rule: include the PO only when a decision can't be deduced or logically inferred (true tie after enumeration); otherwise log and continue. | grill-me | Refines D2: the middle is plan-grill (ask on true ties), not blanket plan-grill-auto. Fate of the `feature` skill itself → D8. |
| D7 | Always-ask decisions | closed | Always stop for the PO on: (a) adding a new dependency; (b) choosing to patch on top (workaround / hasty coding) instead of the structural fix. Plus D3 conflicts and D6 true ties. | grill-me | (b) matches layer-consistency-check's existing WARNING, WORKAROUND stop; (a) is new and must be wired into dont-reinvent-the-wheel and implement. |
| D8 | `feature` vs `plan` | closed | Fold `feature` into `plan` and consolidate; no separate feature skill. | grill-me | PO: feature is just planning a feature. Supersedes the D6 agent inference that feature stays a specialist. |
| D9 | Interview method per phase | closed | One shared ask protocol (one question per turn, options + challenge, ask only on true ties per D6, always-ask per D7, conflict flag per D3, log to ledger) + a short per-stage "what to ask" focus section. | grill-me | clear-winner after PO raised it. Rejected: one universal interview (loses phase focus); separate interview skill per phase (duplicates mechanics — how grill-me / plan-grill / plan-grill-auto drifted). |
| D12 | Appetite / size estimate | closed | Agent estimates size (XS–L) from: the first refinement (`/refine-request` output) + the edges it touches + the refactor work needed for a clean implementation (cleanup is part of the size, not a separate optional job). Estimate is shown in the Stop 1 summary; PO may object. A recorded estimate counts as an earlier choice, so overrun → D3 conflict stop. | grill-me | PO is not asked to guess size. Confirmation step not stated by PO → shown-in-summary default (agent inference). Names Stop 1's first step `/refine-request`. **Amended/superseded by D44, D51.** |
| D10 | Loop shape | closed | STOP 1 Bet: agent proposes 2–3 ranked next directions → PO picks → `/refine-request` (refine, scope) → size estimate (D12). Autonomous: Plan → Build → Check → PR with preview; interrupts only D3, D6, D7, estimate overrun. STOP 2 Review on preview: pass → land / fix → inner loop (Build → Check → preview, no re-bet) / rethink → back to refine. Autonomous close: land, promote decisions to DOC_PRODUCT_DECISIONS.md, `learn` only on troubled laps, propose next bets. | grill-me | Agent proposal at PO's request ("improve this using all your wisdom"); PO engaged and amended via D11/D12. Prioritize moved to the front of Stop 1. **Amended/superseded by D44, D50.** |
| D11 | Stop 2 timing | closed | PO tests the PR preview before landing; only a pass merges. Amends D2 ("test the shipped update" → "test the preview"). | grill-me | Rejected: test after landing, size-dependent, feature flags. **Amended/superseded by D47.** |
| D13 | Target loop skill set | closed | 8 loop skills: `refine-request` (Stop 1: grill-me + router backlog intake + feature reqs + prime-on-demand + size estimate), `plan` (absorbs feature, plan-grill, plan-grill-auto, quick-piv as XS/S depth, review-dev-plan as M/L step), `implement` (+D7 dependency stop), `validate`, `ship` (finish + push + bundle-ship + git-workflow PR/CI steps), `review-preview` (Stop 2 + close), `ask-protocol` (D9 shared), slim `router` (locate position in loop, resume). | grill-me | Rejected: ~5-skill merge, separate quick-piv fast path, no router. Specialists, rules and meta skills sorted later. **Amended/superseded by D39, D40.** |
| D14 | Where next directions come from | closed | A `backlog-management` stage runs at the start of Stop 1, before `/refine-request`: agent reviews the backlog order and suggests priority changes; PO confirms. Base: TMI-apps/MILA `.agents/skills/backlog-management/SKILL.md`. | grill-me | Backlog file order stays the priority SSOT; agent proposes, PO confirms (no silent reorder). Integrate before refine-request. |
| D15 | backlog-management port shape | closed | Port the generic core from MILA: catch-up (archive landed tasks via git log + changelog + archive evidence), prioritize (full proposed order, one-line reason per move, PO confirms top), hand off to `/refine-request`. Signal steps (error/feedback read, status write-back, link/orphan tasks) become an optional adapter section an app enables once it has such tables. | grill-me | Rejected: port whole + add tables, tasks-only, Stop-2-feedback-only. |
| D16 | Backlog ranking criteria | closed | Blockers/prerequisites first; then value (vision fit + PO feedback) ÷ size estimate (D12), cheapest high-value first. With the signal adapter on, add impact × frequency. | grill-me | Rejected: vision-only, keep-PO-order-flag-only, PO value tags. |
| D17 | Stop 2 feedback → backlog | closed | Non-blocking Stop 2 feedback ("later", nice-to-have, newly noticed gaps) is written as backlog tasks; Stop 2's "propose next bets" runs backlog-management's prioritize step. | grill-me | clear-winner: keeps one priority SSOT (app-tasks.json) and makes PO test feedback the default signal. **Amended/superseded by D50.** |
| D18 | `/refine-request` output | closed | One-page `BRIEF.md` in the job folder (problem, success check, in / out of scope, touched edges, size estimate) + `DECISIONS.md` rows. User stories / journeys only when the work spans roles or journeys and size ≥ M. | grill-me | Replaces `feature` requirements artifacts (D8). Rejected: decision rows only, full requirements always, brief inside backlog task. |
| D19 | `/refine-request` interview style | closed | Draft first: agent reads backlog task, vision, DOC_PRODUCT_DECISIONS / DECISIONS, and code, drafts `BRIEF.md` silently (**not shown** — PO doesn't read it). Asks only: gaps it couldn't infer, true ties, and impactful design decisions. Zero-question runs are possible but rare. | grill-me | PO: brief is for the agent, not the PO. Adds "impactful design decisions" as an ask category beside D6 ties (definition → D20). Rejected: interview from scratch, draft-and-go, grill against preview. **Amended/superseded by D43.** |
| D20 | Which design decisions are "impactful" (always ask) | closed | Always ask: data / irreversible changes (schema, migrations, deleting or transforming stored data, auth / permission models); cost or external services (paid usage, quotas, third-party calls, privacy). Everything else: agent decides intuitively. | grill-me | Rejected as always-ask: visible behavior / defaults, new feature coupling (agent judgment). |
| D21 | Building on an unclean foundation | closed | When the change would patch onto code that is not a clean, deep, well-named module, `plan` includes the cleanup and routes it to a foundation specialist during planning; cleanup counts toward the size (D12). Not a PO stop unless it becomes a D7(b) patch-on-top choice. | grill-me | PO: "target an expert on that during the plan". Which specialist → D22. |
| D22 | Foundation cleanup specialist | closed | Port TMI-apps/MILA `.agents/skills/improve-codebase-architecture` (deep-module lens: depth, seams, deletion test, LANGUAGE.md glossary) as the specialist `plan` calls under D21, scoped to modules the change touches. `consolidate` / `optimize2` become its sub-lenses later (C8). | grill-me | Rejected: consolidate as-is, new merged foundation-review now, always-on rule only. **Amended/superseded by D53.** |
| D23 | Pre-build plan gates (M/L) | closed | One merged plan-review step: critique lenses (`review-dev-plan`) + rule-compliance lens (`validate` plan-review) run in parallel; agent applies contract must-fixes as Amendments, then `implement`. | grill-me | Replaces two sequential gates. `validate` keeps impl-review after build. Rejected: keep both, critique only, size-scaled gates. |
| D24 | "Don't ask me" mode | closed | Delete `plan-grill-auto`. The shared `ask-protocol` gets an "away" switch ("don't ask me"): agent decides true ties itself and logs them; D3 / D7 / D20 items do not block — the agent proceeds provisionally and queues them for the PO at Stop 2 (preview, before landing per D11, so nothing irreversible ships unreviewed). | grill-me | Rejected: no auto mode, switch overrides everything, always-queue-never-block. **Amended/superseded by D46.** |
| D25 | Commit timing vs Model C rule | closed | The `ship` stage commits, pushes and opens the PR on its own after `validate` passes; the PO's Stop 2 pass is what merges. Update `git-workflow` § Mode behavior table → **commit timing** (Model C) accordingly. | grill-me | D3 conflict with the existing rule ("commit when the user asks") resolved by PO. Agents still never write to `main` directly. A/B rows to re-check in plan. Rejected: ask before every commit, local preview without commit, draft PR. |
| D26 | Direct requests and the backlog | closed | Anything the PO points the agent at now goes to the top of the backlog and starts — bug or not. backlog-management's reorder proposal applies to the rest. | grill-me | Supersedes the open bug-entry question. |
| D27 | Bugs in refine | closed | Bugs run through `/refine-request` like any request; the depth of the required (and wished) fix decides if and how much plan is needed, via the same size estimate (D12). No separate bug lane; `debug` is a specialist called inside the loop. | grill-me | PO stated. |
| D28 | Time words in harness docs | closed | No relative time words ("today", "current", "now") for harness state in docs; cite the harness version (`package.json` version, e.g. v0.42.0) or a commit instead. | grill-me | PO flagged MAP.md "Skills today". Candidate rule line for `code-style` / doc conventions in plan. |
| D29 | Skill names | closed | Rename the replacement skills to agent-intuitive, self-explaining names. | grill-me | Naming convention → D32. |
| D30 | Rework phasing | closed | Phased, breadth-first: phase 1 = descriptions and edges (triggers, in / out, calls, called-by) for **all** replacement skills; phase 2 = build each skill on one recurring structure (template). Not one skill per phase. | grill-me | PO: too big for one pass; existing skills are too messy to patch. |
| D31 | Cross-referencing between skills | closed | Skills must reference the skills they call and hand off to (and who calls them) explicitly, from inside the skill. Part of the recurring structure (D30) and checked in phase 1 edges. | grill-me | PO: not enough referencing in v0.42.0. |
| D32 | Skill naming convention | closed | `<category>-<verb>-<object>`: `loop-*` (loop stages + shared ask protocol), `spec-*` (specialists), `meta-*` (harness maintenance, onboarding, overlays). | grill-me | Rejected: plain verb-object, numbered stages, category folders. **Amended/superseded by D39.** |
| D33 | C9 corrections as skills | closed | Always-on correction cores move into rule bodies: naming (role names, mark 2nd copy, extract 3rd+) → `code-style`; assumption check before changing behavior → `architecture`. The workaround-shape rubric + alert template stay as `spec-check-layer`, called when the rule fires. `name-the-mechanism` is deleted (no `spec-name-mechanism`). | grill-me | Rejected: both fully into rules, both stay specialists, enforce in tooling. |
| D34 | C10 + C7 process inside rules | closed | Delete `workflow` rule (hand-off checklist → `loop-check-change`; "where things live" → `AGENTS.md`). `agent-behavior` keeps role, success-without-PO-test ban, protected files; Decision Questioning Protocol → `loop-ask-owner`. `git-workflow` keeps branch models, mode table, protection; PR / CI watch / promote → `loop-ship-change`. `debugging` keeps logs, API troubleshooting, pagination; strategy + scientific method → `spec-debug-runtime` (absorbs `hypothesis`). Moved parts link back to their rule. | grill-me | Rejected: workflow as thin index, keep debugging whole, rules-only-point. |
| D35 | C8 "make better" group | closed | Three specialists by question: `spec-deepen-modules` (structure: MILA deep-module skill + `consolidate` + `modularity-review` + `optimize2` design/approach levels); `spec-simplify-flow` (`challenge` + `standards-align`); `spec-optimize-performance` (`optimize2` efficiency/complexity + `react-perf-vite`). `review` becomes a UI lens inside `loop-check-change`. `improve` deleted (D1). | grill-me | Rejected: separate component rubric, one specialist with lenses, keep improve as PO entry. |
| D36 | C11 meta skills | closed | PO invokes `meta-*` directly (D1 covers specialists only). `meta-audit-harness` = one audit with two lenses (coherence + context cost; merges `align-harness` + `tighten-harness`); `meta-intake-harness` feeds findings into it. | grill-me | Rejected: keep audits separate, harness work as backlog, scheduled audits. |
| D37 | Skill admission guard | closed | No skill may be committed unless the meta layer has organized it: adding or changing any `.agents/skills/*/SKILL.md` routes through `meta-write-skill` (recurring structure, naming D32, edges D31, catalog entry), and an enforcement check (pre-commit + CI) rejects a skill that fails that structure or is missing from the catalog. | grill-me | PO: "can't introduce exotics in a local environment without precautions". Check design in phase 2 (enforcement layer: `scripts/*`, `.husky/*`). |
| D38 | C12 router scope | closed | `loop-route-next` as catalogued: locate loop position, resume, load context on new chats; no specialist entry rows. | grill-me | clear-winner: follows D1 + D13. |
| D39 | Loop skill names | closed | `router` (unprefixed single entry; `/loop` collides with the Claude Code built-in), `loop-backlog`, `loop-refine`, `loop-plan`, `loop-build`, `loop-check`, `loop-ship`, `loop-verdict`. No `-change` suffix (the whole loop is about changes). | critique | Amends D32 for loop skills. |
| D40 | What is a choice; where the stop list lives | closed | A choice = ≥2 options that leave different results outlasting the lap (user-visible, data, cost, code structure); swappable-within-lap details are not choices. Ask only when it is on the always-ask list (D3 conflict, D7 dependency / patch-on-top, D20 data / cost) or a true tie (D6), AND it can't be derived from vision, decisions or code. The "when" moves into `agent-behavior` rule (replaces Decision Questioning Protocol); the "how" (question style) becomes a shared reference. `loop-ask-owner` is deleted. | critique | D1: always-relevant → rule. |
| D41 | Onboarding | closed | Delete `meta-onboard-app` / `start`. Onboarding = the seeded backlog tasks (Supabase, Hosting, Vision, Theme), picked first by `loop-backlog` as blockers; skill content moves into those task descriptions. | critique | |
| D42 | Adoption guides and fork migration | closed | `meta-write-adoption-guide` is called by `meta-write-skill` / `meta-audit-harness` when a harness change lands; its guide is the fork porting note, including the rename map. `meta-intake-harness` applies it in forks. No alias skills. | critique | |
| D43 | End of Stop 1 | closed | Stop 1 ends with one line: "Building: X. Not: Y. Size: S." No wait; the PO replies only if it is wrong. | critique | Cheapest catch of a misunderstanding. |
| D44 | No size L | closed | Sizes are XS / S / M. Work estimated larger is cut into laps of ≤ M, each with its own preview. | critique | Bounds the cost of a wrong direction to one slice. |
| D45 | Concurrency | closed | One lap in build stages at a time. A lap at Stop 2 or parked on a question waits on the PO and does not count. Mid-lap interruption: push the branch at the next phase gate, task stays `in-progress`. An untested preview ranks as a blocker (D16). Each lap lives on its own branch with everything it writes; git merges it. No locks; `bundle-ship` stays deleted. | critique | |
| D46 | Away switch scope | closed | Away switch decides true ties only. Any always-ask item parks the lap (same "waiting on owner" state as Stop 2) and the agent pulls the next task. No Stop 2 queue; no provisional data changes. | critique | Supersedes D24's provisional-data path (shared staging DB in Model C). |
| D47 | Stop 2 timing across modes | closed | Test before production: Model C = PR preview before merge; Models A / B = `develop` preview before promotion. | critique | Generalizes D11. |
| D48 | Where decisions live | closed | Drop `DOC_PRODUCT_DECISIONS.md`. Each decision lives where it applies: feature README, app vision, or rule. Job `DECISIONS.md` is lap scratch on the branch, folded into those homes before merge. Stop 2 lists the decision lines the PR diff changes. | critique | Supersedes D5. Conflict check = refine reading the READMEs of touched edges; missed conflicts surface in the diff. |
| D49 | Who checks the agent | closed | `loop-plan` turns the brief's success check into a failing test before code. `loop-check` = that test + suite + CI + rule lint; parallel lens review only at size M. | critique | |
| D50 | Stop 2 answers and lessons | closed | Pass / Change / Drop. Change = PO feedback becomes a new top request through `loop-refine` (depth and size re-estimated; merges Fix and Rethink). Drop closes the PR; its decisions vanish with the branch. Any non-Pass verdict triggers `meta-learn-lessons` before merge; lessons ride on the same PR, and Pass (with rule changes listed) counts as protected-file consent. | critique | Supersedes D10 exits and the "troubled lap" trigger. |
| D51 | Size overrun trigger | closed | Overrun = the diff touches a feature area outside the brief's listed edges. | critique | Makes D12's overrun stop measurable. |
| D52 | Rollback and post-release | closed | Rollback = revert PR raised as a Change request (top of backlog, D26); Cloudflare keeps earlier deploys. Post-release watch = next Stop 1 backlog catch-up (+ signal adapter). | critique | No new stage. |
| D53 | Specialist triggers and threshold | closed | Triggers live in the caller's Calls list as "if X → call Y". A specialist is a skill only with ≥2 calling stages; otherwise it is a reference inside its caller. `spec-research-api`, `spec-review-precedent`, `spec-deepen-modules`, `spec-remove-feature` → `loop-plan` references. | critique | Name-the-mechanism threshold applied to skills. Amends D22 placement. **Amended by D56.** |
| D54 | Non-repo work | closed | No repo change → not a lap: answer directly, no ledger. A spike is a normal lap ending in Drop or Change. | critique | |
| D55 | No-loss port map | closed | In phase 2, every replacement skill carries a port map of each v0.42.0 section it absorbs: kept / moved to X / dropped because…. `meta-audit-harness` keeps `align-harness`'s no-information-loss gate and checks it against those maps. | weak-spot review | Covers lost content: grill-me non-goals + neighbor map, feature journey mapping, start gates, finish version / smoke / onboarding sync, learn reverse audit, depth of optimize2 / consolidate / review. |
| D56 | Guard triggers live in rules | closed | Always-on rules keep the proactive triggers (`architecture`: industry precedent, reuse-before-custom, layer consistency; `code-style`: naming). The "if X → call Y" lines in loop skills point back to the rule; they are not the only trigger. | weak-spot review | Consistent with D1. Restores v0.42.0's proactive pattern-review trigger beyond size M. Amends D53. |
| D57 | Owner may call specialists directly | closed | The owner may invoke any `spec-*` skill outside a lap (audit, cleanup, debug). If the result needs a repo change, the agent adds it to the backlog as a task. | weak-spot review | Softens D1 (specialists never the owner's entry point), approved by PO. |
| D58 | Template vs write-a-skill / skill-creator | closed | Drop `category` (prefix carries it); triggers live only in the description (≤ 1024 chars, "Use when … Not for …"), so Edges has no Trigger row; add `## Examples` (input → output); writing rules: explain why over ALL-CAPS, consistent terms, references one level deep, TOC over 300 lines; body ≤ ~250 lines; `scripts/` for deterministic work. | template review | Compared with MILA `write-a-skill` and Anthropic `skill-creator`. |
| D59 | Skill evals | closed | `evals/` in the skill-creator / `claude plugin eval` layout. Each `loop-*` skill gets 2–3 cases run against its v0.42.0 originals as the baseline during the port; skills with neighbors get trigger queries with near-misses. The admission check verifies `evals/` exists for `loop-*` skills; it does not run them. | template review | Behavioral no-loss check beside the D55 port map. |
| D60 | Claude Code skill discovery | closed | Generated `.claude/skills/` mirror of `.agents/skills/`, vendored from MILA `scripts/sync-agent-config.mjs` (skills kind only); pre-commit refreshes it, CI `--check` fails on drift. | template review | Without it, descriptions never trigger in Claude Code. Updates the CLAUDE.md note. |
| D61 | Batch 0 approval | closed | PO approved PHASE2 update + batch 0, including protected writes (`.agents/skills/**`, `.husky/pre-commit`, `.github/workflows/ci.yml`, `projectStructure.config.cjs`). | template review | |
| D62 | Rule edits land with their destination | closed | A rule edit that hands content to a skill lands in the batch that builds that skill, so no rule ever points at a skill that doesn't exist yet: `git-workflow` commit timing C + Stop 2 per mode, `workflow` deletion and D50 Pass-as-consent → batch 2; `debugging` strategy split → batch 3. | batch 1 | clear-winner: the alternative (land them now) leaves rules pointing at missing skills. |
| D63 | Styling-scope and heavy-operation asks vs the stop list | closed | The agent decides: styling defaults to global tokens and reports the scope used; heavy operations take the cheaper design, with the trade-off recorded in the plan or PR. Both rules keep their guidance and point to `agent-behavior` § When to ask for real stops. | conflict (D3) | Resolves the clash between D20/D40 and `code-style` § Styling scope + `architecture` § Performance cost risk. |
| D64 | Batch 2 deletion scope | closed | Batch 2 deleted every v0.42.0 skill whose replacements are all built: grill-me, feature, plan, plan-grill, plan-grill-auto, quick-piv, review-dev-plan, validate, api-integrate, pattern-review, purge-skill, consolidate, modularity-review, implement, review, finish, push, bundle-ship, start; plus `improve` (retired, D35) and the `workflow` rule (D34). Port-map completeness (D55) passes for all of them. | batch 2 | Earlier note expected validate / consolidate / review in batch 3; they are fully replaced by loop-plan + loop-check, so they went now. `optimize2` stays until spec-optimize-performance exists. |
| D65 | Onboarding home | closed | `start`'s ordered gates live in `loop-backlog/references/onboarding.md`; each seeded task's description points at its gate. | batch 2 | Refines D41 (keeps the walkthrough — weak spot #10). |
| D66 | Loop → specialist links during the transition | closed | Until batch 3, loop skills call the v0.42.0 specialists by their current names (`debug`, `prime`, `challenge`, `optimize2`, `dont-reinvent-the-wheel`, `layer-consistency-check`, `learn`); batch 3/4 swaps the links to `spec-*` / `meta-*` and makes Calls ⇄ Called by reciprocal. | batch 2 | No skill links a folder that doesn't exist. |
| D67 | What the `debugging` rule keeps after the split | closed | The rule keeps Logs, API troubleshooting, filtering / pagination, the reductive strategy and user test instructions — always-on corrections (D1), also for features. Only scope reduction and test planning move to `spec-debug-runtime/references/strategy.md`; the scientific-method procedure and hypothesis mode live in that skill. Merged pairs (`debug` + `hypothesis`, `challenge` + `standards-align`, `optimize2` + `react-perf-vite`) lose their router tiebreaks; the skill picks the mode. | batch 3 | One home per instruction; no tiebreak between modes of one skill. |
| D68 | Meta layer build | closed | The seven `meta-*` skills keep their source bodies verbatim as references; `meta-audit-harness` holds two lenses (`coherence-audit.md`, `context-cost.md`) and owns `harness_scan`. The skill template and port-map format move to `meta-write-skill`. Slash phrases the owner types (`/learn`, `/caveman`, `/create-skill`) stay in descriptions as triggers. The fork porting note with the full rename map is `documentation/handoffs/SKILL_LOOP_ADOPTION_GUIDE.md`. No v0.42.0 skill is left (legacy allowlist empty). | batch 4 | No aliases (D42); forks apply the map via `meta-intake-harness`. |

## runtime-theming — recovered from `a920c0d^`

Landed in `c4ce5c1` (#7).

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | What drives per-login restyling | closed | Boilerplate provides the mechanism only; no specific policy. Org branding, user preference, and org-then-user must all be buildable on top. | grill-me | Owner: the three expectations (dark mode in a few lines, global radius via theme, restyle per login) illustrate flexibility needs of apps built on this boilerplate, not features to ship now. |
| D2 | What the boilerplate ships as reference | closed | Mechanism (token contract, runtime `applyTheme` API, radius fully token-driven, docs) **plus** a light palette next to the dark one and a toggle that remembers the choice per device | grill-me | Owner picked both. Deferred non-goal: example that loads a theme from the logged-in user's profile (per-login path stays possible via the API, not demoed). Rejected: CSS-only `data-theme` blocks without a JS API (can't apply arbitrary per-org values). |
| D3 | First-visit mode | closed | Follow the OS (`prefers-color-scheme`); toggle offers Light / Dark / System | grill-me | Rejected: dark by default; per-app configurable default; no visible toggle. |
| D4 | What a theme may change | closed | Colors (incl. gradient), typography (font families: body, heading, mono), radius, spacing density (`--spacing`), shadows, motion (duration/easing). Not themeable: breakpoints, z-index, type scale (Tailwind default). | grill-me | Owner picked brand+density+effects, asked if complete vs MUI's theme; agent mapped every MUI section (palette, typography, spacing, shape, shadows, transitions themeable; breakpoints are build-time and z-index is structure). Per-component overrides decided separately (D5). |
| D5 | Per-component restyling | closed | A few component tokens (e.g. `--button-radius`, `--card-radius`), each defaulting to the shared token; typed list, grows only when a real need appears | grill-me | Owner chose after shadcn research + pros/cons matrix. Rejected: global-only (no brand-specific shapes), full MUI-style overrides (against shadcn's own-the-source model), structure-as-code only (weak for per-login brands). |
| D6 | Where a theme is authored | superseded by `temp_job_dtcg-tokens` D2 | CSS-first: built-in light/dark palettes in `src/index.css` (`:root` / `.dark`, shadcn convention); a typed token-name list in TS is the single contract; `applyTheme()` accepts only those names; a unit test checks every name is defined in both palettes | grill-me | Owner asked for agent recommendation. Rejected: TS-first theme file (needs anti-flash inline script, breaks shadcn preset paste), DTCG JSON + build step (tooling cost for a boilerplate). |
| D7 | Runtime brand × light/dark | closed | Deferred. v1 `applyTheme(partialTokens)` overrides tokens on top of the active mode (covers accent-only brands). Per-mode brand palettes and mode-locking brands are deferred non-goals until a real app needs them; additive later, no API break. | grill-me | Owner: most apps (≈9/10) won't use per-login branding; per plan-grill § Generality no speculative machinery. |
| D8 | Toggle placement | superseded by D11 | 'Appearance' item (Light / Dark / System) in the profile avatar menu; works signed in or out | grill-me | Rejected: top-bar icon button, both, no toggle (would reverse D2). |
| D9 | Avoiding a wrong-theme flash on load | closed | Tiny inline script in `index.html` sets the `.dark` class from the stored choice / OS before first paint (next-themes pattern) | plan-grill | clear-winner. Lost: CSS-only `@media (prefers-color-scheme)` (duplicates the dark palette and cannot honor a stored manual choice); React effect only (visible flash for users whose choice differs from the OS). |
| D10 | Which palette is the base | closed | `:root` = light, `.dark` = dark (shadcn convention); current brand palette moves to `.dark` unchanged; light palette keeps brand primary/secondary/gradient on light surfaces | plan-grill | clear-winner. Lost: dark as `:root` with a `.light` class (breaks shadcn presets and its `dark:` variant). Light values are agent-chosen starting values, tweakable in `index.css`. |
| D11 | Mode control (replaces D8) | superseded by D12 | One icon button in the top bar that cycles Light → Dark → System; icon shows the current mode; hover text (tooltip + accessible name) says `Theme: <current> (click for <next>)`. No Appearance radios in the profile menu. | owner | Owner, mid-implementation: "way cleaner, just one icon that cycles, only hover text". Uses the kit's Radix `Tooltip`. Not on `/tasks` (no top bar there). |
| D12 | Mode control placement (replaces D11 placement) | closed | The cycling icon (Light → Dark → System, tooltip naming current and next) lives in the profile menu, as the last item in a footer row at the bottom right; not in the top bar. It is a menu item (keyboard reachable) that keeps the menu open on click. | owner | Owner: "the toggle should still be within the profile menu, right bottom of that menu". |

## harness-skills — recovered from `a920c0d^`

Landed in `380afa0` (#52). Scope: `align-harness` (now `meta-audit-harness`), `update-harness` (now `meta-intake-harness`), and a broadened `learn` (now `meta-learn-lessons`).

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | Fate of `improve-skill-library` | closed | Absorb — rename to `align-harness` and widen scope in place; keep lens-subagent engine + no-loss gate; domains split into `references/domain-*.md` | plan-grill | Asked. Supersedes BACKLOG "do not stretch in place" — this is the dedicated task that backlog reserved (D10 of `temp_job_agents-md-complete-ruleset`) |
| D2 | Harness domains in scope | closed | `AGENTS.md`, `.cursor/rules/**` (bodies + YAML), `.cursor/rules/INDEX.md`, `.claude/rules/*`, `.agents/skills/**`, `ARCHITECTURE.md`, `documentation/DOC_AGENT_WORKFLOW_LAYERS.md`, subagent brief files | plan-grill | clear-winner — user enumerated these; alternatives (skills-only, rules-only) are what we are leaving behind |
| D3 | Ingest folder location | closed | `.agents/harness-inbox/**`, whitelisted in `projectStructure.config.cjs`, contents gitignored (tracked `README.md` only) | plan-grill | Asked. Rejected: `documentation/harness-inbox/*.md` (flat, no folder drops), tracked inbox (noisy diffs, vendored history) |
| D4 | `learn` upgrade depth + pipeline hook | closed | Broaden `learn` harness-wide and bloat-aware; capture mistake signals in existing `DEVELOPMENT_PLAN.md` § Notes during development during `implement`/`debug`; `finish` reads them and offers `/learn` before the handoff card; `bundle-ship` + `push` point at the same block | plan-grill | Asked. Rejected: retrospective-memory-only prompt in three skills; `finish`-only (bundle-ship bypasses it) |
| D5 | Job scope | closed | Author the skills + wire the spine, **then** run `align-harness` once; **apply** only capped trivial fixes in-job — structural fixes → follow-up job (D17) | plan-grill + review-dev-plan | Supersedes original "apply all approved fixes in this job". Phase 6 findings drive a separate `temp_job_harness-fixes` plan when blast radius is large |
| D6 | AGENTS ↔ rules YAML drift enforcement | closed | Audit-only lens inside `align-harness`; no dedicated catalog validator script, no CI wiring. D13 `harness_scan` may compare rows vs frontmatter as facts-only output | plan-grill | Rejected: `scripts/validate-harness-catalog.cjs` + CI. D13 supersedes the "no script" half for deterministic facts only |
| D7 | Skill names | closed | `align-harness` and `update-harness` | plan-grill | Asked. Rejected: `improve-harness` (backlog reservation; collides with `improve` facade), `harness-align`/`harness-update` pair |
| D8 | `align-harness` vs `update-harness` boundary | closed | `align-harness` = coherence of what is already in-repo; `update-harness` = intake of external content into the harness. Foreign-skill alarm is raised by `align-harness` and hands off to `update-harness` | plan-grill | clear-winner after enumerating alternatives |
| D9 | Persisted audit artifacts location | closed | Move live artifacts to `documentation/jobs/harness/` (registry, ledger, backlog, update reports); leave dated outputs in `documentation/jobs/skill-library/` as archive | plan-grill | clear-winner |
| D10 | Authoring path for the two skills | closed | Use `create-skill` for drafting/description work inside the plan phases; do not fork a second authoring procedure | plan-grill | clear-winner |
| D11 | Rule file extension (`.md` vs `.mdc`) | closed | Rename all 14 `.cursor/rules/*/RULE.md` → `RULE.mdc`; `AGENTS.md` stays the portable catalog | plan-grill | Evidence: cursor.com/docs/rules — plain `.md` in `.cursor/rules` is ignored |
| D12 | Always-on line budget | closed | Measure and report only in this job; over-budget is **advisory warning**, never hard block. Restructure 2,044 always-on lines → follow-up job | plan-grill | Sets severity tier for budget lens |
| D13 | Deterministic scan script | closed | `.agents/skills/align-harness/scripts/harness_scan.*` — light, structure-agnostic (D20); judgment lenses stay subagents; no CI/hook wiring | plan-grill | Whitelisted via `.agents/skills/*/scripts/*` |
| D14 | `AGENTS.md` `@` imports after `.mdc` rename | closed | **Option C:** drop `@` imports for the five rules Cursor auto-loads (`architecture`, `file-placement`, `code-style`, `workflow`, `agent-behavior`); keep portable **catalog rows** (path + YAML description) for Claude/Codex on-demand; keep `@.cursor/rules/INDEX.md` only | user + review-dev-plan | Avoids ~1,200-line double-load in Cursor; aligns with D12. `testing` / `debugging` / `security` stay catalog-only (no `@` today) |
| D15 | `update-harness` confirmation granularity | closed | Batch report confirm in one pass; per-item asks only for new-file creation, rejection, and protected-path writes | plan-grill | Batch = review; apply to `.cursor/**` still needs explicit approval per D18 |
| D16 | Inbox provenance record | closed | Committed update report is provenance SSOT; required fields: `origin`, `source URL or path`, `license/attribution` (or `unknown`), `content summary`, disposition | plan-grill | One-line origin note at drop time still required |
| D17 | Phase 7 scope | closed | Phase 6 = findings only (issue table, user picks). In-job apply cap: ≤5 **blocking** rows, no renames, no multi-file SSOT moves. Everything else → `documentation/jobs/temp_job_harness-fixes/` | review-dev-plan | Rebel + scale/mod consensus |
| D18 | Job-level protected-file consent | closed | One upfront scoped approval covering: `projectStructure.config.cjs` (×2), `.gitignore`, 14× rule renames, `.agents/skills/**` rewrites, and Phase 7 capped apply set. Record in plan **Decisions made** at implement start | review-dev-plan security lens | Per-path re-ask only when scope expands beyond this list |
| D19 | Concurrency policy | closed | Land or stash `feature/agents-md-portable-catalog` AGENTS work first; implement on dedicated `feature/harness-skills` branch; no parallel harness-maintenance agents on same checkout during Phases 1 and 6 | review-dev-plan | Thread continuation risk |
| D20 | `harness_scan` contract | closed | **Light + structure-agnostic:** discover by glob/link-walk from manifest entry points; emit facts not verdicts; fail soft (`unknown shape`) not hard error; no hardcoded file inventory; no import of `projectStructure.config.cjs` | user + review-dev-plan | Prevents script rot when harness layout changes |
