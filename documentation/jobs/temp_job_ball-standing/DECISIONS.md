# Decisions — ball-standing

Job: `temp_job_ball-standing`
Updated: 2026-12-23

## Closed

| id | topic | status | choice | source | notes |
|----|-------|--------|--------|--------|-------|
| D1 | what standing on a physics object means | closed | jump grace only; `grounded` stays false | loop-plan | clear-winner. As a kart's rider (kart K8), and an object is never terrain to a blob (physics-objects D2). Setting `grounded` would run the terrain walk on a ball and bring crouch, landings and headbutt recharge with it |
| D2 | when a blob rests on one | closed | the object is under it (contact normal within about 53° of straight down) and it is not moving off it | loop-plan | clear-winner: a side bump, a ball from above and a bounce stay as they were |
| D3 | does the jump push the ball down | closed | no | loop-plan | the contact code gives no such push; adding one would change how balls feel |

## Open

None.
