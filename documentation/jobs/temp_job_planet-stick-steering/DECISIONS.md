# Decisions: planet-stick-steering

| ID | What | Status | Pick | By | Why |
|---|---|---|---|---|---|
| D1 | what the stick means on a planet | closed | the side you push it to on the screen: run there and stop, crouch toward the planet, steer that way in the air. The new default, in place of "By the screen"; "Along the ground" stays in the menu | owner, 2026-12-26 | "steering on planets should always relate to the side you want your character to move to". Takes the place of planet-gravity D1 |
| D2 | where the translation sits | closed | still outside the sim, now before every sim step; the sim got one new input, `moveY` (toward the feet) | agent | recorded rounds, computers and flat levels stay as they are |
| D3 | angles | closed | rest 8° / 16°, crouch 40° / 50° (enter / leave), a new push after 35° or letting go | agent | a run stops in 19 units, 8° on the smallest planet; the crouch zone is the quarter it is on flat ground |
| D4 | crouch roll | closed | starts from 25° off the way down, lasts until the blob is where the stick points | agent | on flat ground 15° is enough, but round a planet nobody aims straight down that well |
| D5 | landing with the stick held toward the planet | closed | it runs on to where the stick points, the way it was going when both ways are as long | agent | standing still would feel stuck; crouching needs a new push |
| D6 | strength in the air | closed | full steering from 0.6 of the stick to the side; toward the planet 35 % more gravity | agent | measured: held-stick flights take 1.6 s on average, 3.5 s at most on Planet Hop, against 2.1 and 5.7 along the ground |
| D7 | names in the menu | closed | "Where you push" and "Along the ground" | agent | say what they do |
| D8 | keyboards | **open, owner** | until then along the ground as before, whatever the setting says; the menu note says so. Proposal: the same rule for the keys, with the key away from the planet as jump | owner | the up key is the jump key, so the rule can't simply be copied |
