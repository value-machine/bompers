# move-hints

## Purpose

Teaches the moves while people play: a key bubble over a player's own blob asks for the next move with that player's own keys or pad buttons, and goes once the move is done (owner pick 1A on the options page "Bompers first minutes", teaching-bubbles D1). It replaced the one-line controls hint. The feature reads the match and draws; it never changes the simulation.

## Structure

| Layer    | Path                            | Purpose                                                                                                                                                                                              |
| -------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Types    | `types/moveHints.types.ts`      | `MoveId`, `MoveHint` (one bubble: player, move, key caps, words)                                                                                                                                     |
| Services | `services/moveLessons.ts`       | `MOVE_LESSONS`: the ordered list of moves, each with its words, keys, when it is useful and what counts as done. A new lesson is one entry here                                                       |
| Services | `services/moveCoach.ts`         | `createMoveCoach(sources)` → `observe(world, { players, inputs })` once per frame after its steps, `newRound()`; what each input device has learned, kept until the page closes                       |
| Services | `services/bubbleLayout.ts`      | `placeBubbles` (pure): over the blob, inside the screen, stacked when blobs stand close, under the blob when there is no room above                                                                   |
| Services | `services/keyBubbleRenderer.ts` | The bubbles in screen px: caps, words, tail, pop in and out                                                                                                                                          |
| API      | `api/moveHintsApi.ts`           | The seam `match` uses                                                                                                                                                                                |

## Dependencies

- `player`, `dive`, `combat` (fighters, events, `healthRowTop`), `blob-fire`, `ice`, `karts` through their `api/` files, read only.
- Shared: `gameInputLabels` (key names from the real bindings; never list keys here), `gameInputMapping` (`inputSourceKey`), `easing`, `outlineWidth` (`inkStroke`), `gamePalette`, `gameFont`.
- Used by `match`: the session runs the coach, the renderer places the layer between the world and the HUD. The trailer director passes no hints, so it shows none.

## Decisions

- One bubble per blob, in this order: wall jump while on the wall, run, jump, again in the air, headbutt, then crouch, then rocket jump. The last two wait for the basics the blob can do at that moment; an armed one skips the headbutt. A move done out of turn counts; the hop of a menu press still held when the round opens does not (teaching-bubbles D3).
- Learned counts per input device until the page closes: rematches and new matches stay quiet. A device that sits out a match is forgotten, because someone else is likely to take it (D2).
- Useful means: wall jump, in the air and pushing into a wall; crouch, on the ground and on fire (a crouch skips the burn's second chunk) or hurt in the last 3 s by a hit crouching helps against; rocket jump, a loaded rocket launcher in hand (D4). The first two stay 1.2 s longer, so a short slide or a hop does not flick them on and off. These three stop after 8 s on screen in total; the basics stay until done (D5).
- The latest hit decides about the crouch bubble: one that crouching does not help against (`ignoresCrouch`: a bomb from the sky, a burn's chunk once the fire is out) takes the bubble away (crouch-and-freeze-credit D1).
- No headbutt bubble while a weapon is held: the button shoots then (D6).
- No bubble while the blob is out, frozen or in a kart, or when the round is over (D7).
- The bubble sits above the over-head hearts, and under the blob when the HUD cards leave no room (D8). Bubbles never overlap each other; one that covers someone else's blob turns see-through (D9).
- Fixed on-screen size like the HUD, whatever the camera zoom (D10). Silent until the owner picks a sound on a listening page (D11).
- Roll and right-stick aim have no bubble of their own (not in the owner's pick).
- On a level with planets, with the planet controls on "Where you push", a keyboard player's bubble names the key that jumps or crouches where the blob stands (`keysFollowDown`; planet-keyboard-steering D10).
