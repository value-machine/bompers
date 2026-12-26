# Decisions — planet-gravity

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
