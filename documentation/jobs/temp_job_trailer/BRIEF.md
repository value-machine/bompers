# Trailer lap: 30 s trailer

**Ask (owner):** a 30 second trailer on different maps, showing different weapons in use, the flamethrower and the ice beam blasting into each other, a knockout montage, and a custom celebratory end scene.

**Picks (owner, via the orchestrator):** end scene B, group jump freeze; music `final.mp3`; the game's sounds mixed under it. On the shot list: "less symmetry and more playfulness in the shots. especially staged shots like the celebration should be a mess and more closeup. each bomper different angle/size/expression. more variation in the shots. Also want a smooth motion cut of air-rolling bompers through different scenes with different weapons on their head firing."

**Output:** 1920 × 1080, 60 fps, 30.0 s mp4, rendered by the dev-only director (`src/features/director/README.md`). The mp4 lives on branch `claude/trailer-render`, not in the repo.

## Final shot list (1800 frames at 60 fps)

| Time (s)    | Map             | Shot | Camera |
| ----------- | --------------- | ---- | ------ |
| 0.00–2.50   | Ball Playground | Cold open: tight close-up on yellow among the beach balls, red beside it; red rocket-jumps twice up out of the frame | zoom 5.5 off-centre, tilted, whips out to a low tilted wide |
| 2.50–4.37   | Ball Playground | Green boards a kart, ploughs through the ball pile and knocks blue rolling | low tracking, slight tilt |
| 4.37–6.25   | Floating Garden | Blue fires a homing missile off its plateau; it curves down onto red | wide tilted, then a hard punch-in on red at the hit |
| 6.25–7.75   | Bonfire Bridge  | Yellow torches the cardboard bridge and red on it | low, tilted, pushing in |
| 7.75–9.37   | Slush Bowl      | Blue's freeze-ray mist turns green into a block, red dashes in and shatters it | tight, tilted the other way |
| 9.37–13.12  | four maps       | Air-roll motion cut: red (rocket, Floating Garden), blue (homing, Slush Bowl), yellow (torch, Bonfire Bridge), green (freeze ray, Beach Court) dash-roll through the air firing | each blob locked at the same screen spot, one camera roll turning across the four cuts |
| 13.12–14.00 | Crystal Gap     | Stand-off close-up on red (crouching) | zoom 6.4, low, tilted |
| 14.00–15.00 | Crystal Gap     | Stand-off close-up on blue (a hop) | from the other side, higher, tilted the other way |
| 15.00–18.75 | Crystal Gap     | Beam clash on the music lift: torch against freeze ray, the steam wall off-centre, yellow hops through it | slow push in, roll swinging across |
| 18.75–24.37 | six maps        | Knockout montage, uneven cuts: rocket point-blank (Beach Court), dash headbutt (Start Arena), shatter (Slush Bowl), kart (Ball Playground), homing (Floating Garden), rocket off the bridge (Bonfire Bridge) | a new size and angle per cut |
| 24.37–30.00 | end scene       | Group jump freeze: four blobs at different depths, sizes, turns and faces (red squeezed `><`, blue panic pupils, yellow wide pupils, green huge and cut off by the frame), white flash, star burst, confetti, BOMPERS slams in letter by letter; a second burst on the music's final hit | close, tilted, slow push in |

## Not done / limits

- The air-roll cuts are hard cuts on a matched screen position and camera roll, without an added whip blur.
- The end scene's sounds (four jumps, the freeze burst, the round-end cheer under the title) are placed by the scene, not played by match code: the scene has no round.
