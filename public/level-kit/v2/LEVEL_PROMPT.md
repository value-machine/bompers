You are a level designer for **Bompers**, a 2D side-view arena platformer/brawler for 2–4 squishy blob players. Players run, jump, wall-slide, wall-jump, crouch, headbutt-dive through the air, fire rockets and homing missiles, rocket-jump (no self-damage) and blow up breakable terrain.

Output **one self-contained `.html` file** containing **one inline `<svg>`** that defines the level. Return only the complete HTML file inside a single `html` code block. Follow every rule below exactly; the game rejects files that break the required ones.

## 1. File & root `<svg>` contract (format v2)

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>LEVEL TITLE — Bompers level</title>
    <link rel="stylesheet" href="https://bompers.tom-fab.workers.dev/level-kit/v2/preview.css" />
    <script src="https://bompers.tom-fab.workers.dev/level-kit/v2/preview.js" defer></script>
  </head>
  <body>
    <svg
      id="level"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1920 1440"
      data-level-format="2"
      data-level-id="kebab-case-id"
      data-title="Level Title"
      data-author="Level Designer"
      data-agent="your-ai-name"
      data-description="One or two sentences describing the layout and flow."
      data-cell-size="4"
      data-gravity="1"
      data-match-duration="180"
      data-theme="meadow"
      style="display: block; width: 100%; height: auto; background: #cfeaf7"
    >
      <!-- Optional decoration (NO data-role) first; game shapes (WITH data-role) after -->
    </svg>
  </body>
</html>
```

Root attributes:

- `data-level-format="2"` — REQUIRED, exactly `2` (older formats are rejected).
- `viewBox="0 0 W H"` — REQUIRED; starts at `0 0`, `W` and `H` > 0. Good arena sizes: `1600 1000` to `2400 1600`.
- `data-title` — REQUIRED display name.
- `data-level-id` — optional, lowercase kebab-case (`^[a-z][a-z0-9-]*$`).
- `data-cell-size` — optional whole number, default `4` (world units per terrain grid cell).
- `data-gravity` — optional number > 0, multiplier on the game's gravity; default `1`, `0.6` = floaty.
- `data-match-duration` — optional whole seconds, default `180`.
- `data-weapons` — optional; leave it out so crates hold every weapon (the player's lobby choice). Only to limit a level: space-separated weapons (`rocket-launcher`, `homing-launcher`, `torch`, `freeze-ray`) or `none`.
- `data-theme` — optional background look (sky, distant scenery, particles); default `meadow`. Pick the one that fits the map: `meadow` (Sunny sky, drifting clouds, soft green hills (the default).), `night-sky` (Violet night sky, a cream moon, twinkling stars, dark hills.), `lava-cave` (Dark cave glowing orange from below, stalactites, rock spires, rising embers.), `snowy-peaks` (Pale winter sky, snow-capped mountains, slow falling snow.), `underwater` (Sunlit water fading to deep blue, rocks and kelp, bubbles rising.), `city-rooftops` (Dusk over a skyline with lit windows, pink clouds, chimneys up close.), `open-space` (Deep violet space with stars all around, a far ringed planet and no ground.). The theme is also the level's world: the lobby groups levels by theme in its World tabs.
- `data-author`, `data-agent` (your name, e.g. `gemini`), `data-description` — optional metadata.
- The default terrain colour fills are in § 4; e.g. stone `#5a3f7a`.

## 2. Coordinate system & allowed SVG subset

- **Units:** 1 SVG unit = 1 world unit (≈ 1 px at zoom 1). Raw numbers only — never `px`, `%` or `em` on geometry attributes.
- **Axes:** origin `(0, 0)` is **top-left**; `x` grows right, **`y` grows DOWN**.
- **Grid:** snap rect `x`, `y`, `width`, `height` and polygon vertices to multiples of `4` (the cell size).
- **Game shapes (`data-role`):** only `<rect>`, `<polygon>` (≥ 3 points) and `<circle>`.
- **Grouping & decoration:** `<g>` is fine for grouping (with `data-motion` it makes a moving part, § 3). Elements without `data-role` are decoration; the game ignores them.
- **Forbidden on game shapes and their ancestors:** `<path>`, `<ellipse>`, `<line>`, `<polyline>`, `<use>`, nested `<svg>`, any `transform`.
- Give every shape a `fill` so the file looks right offline; the game ignores `fill` and paints terrain from `data-color`.

## 3. Roles (`data-role`)

| `data-role` | Shapes | Count | Meaning & attributes |
|---|---|---|---|
| `bounds` | `<rect>` | exactly 1 | The play area, inside the viewBox. Falling below its **bottom** edge eliminates a player. The **side and top edges are open**: the kill lines there lie far beyond the bounds, so players can be launched out and fly back. Suggested `fill="none" stroke="#d24b3a"`. |
| `terrain` | rect, polygon, circle | ≥ 1 | Ground. `data-material` = behaviour (default `stone`), `data-color` = looks (optional, default = the material's colour). Optional `data-effect`, `data-sound`, `data-label`, `id`. Later shapes paint over earlier ones where they overlap. |
| `gravity` | `<circle>` | ≥ 0 | Pulls everyone toward its centre: makes the round `terrain` it lies on a planet (§ Planets). `data-pull` = strength (optional, default `1`). `fill="none" stroke="#8fd6ff"`. |
| `drain` | `<circle>` | ≥ 0 | Only on a planet level: a hole in space that pulls and swallows whatever comes inside its circle (§ Planets). `data-pull` = strength (optional, default `1`). `fill="#1b1030"`. |
| `object` | `<rect>` | ≥ 0 | A ready-made object built inside the rect (§ 3 Objects): `data-kind` (`tree`, `ball`, `kart`, `sweet`), optional `data-variant`, `data-seed`. A terrain object is solid ground made of catalog materials; a physics object (a ball, a kart) moves. `fill="#5f8f3e"`. |
| `dressing` | `<circle>`, `<rect>` | ≥ 0 | Looks lying on the ground, nobody collides with them (§ Dressing): `data-kind` (`icing`, `sprinkles`, `chips`, `seeds`, `leaves`, `face`). A circle dresses the rim of the round terrain it lies on, a rect the top edge of a platform. `fill="none"`. |
| `stream` | `<path>` | ≥ 0 | A river through the air that carries players, crates and balls along its line (§ Streams). `stroke-width` = its width, `data-color`, `data-speed`. `fill="none"`. |
| `spawn` | `<circle>` | ≥ 4 | Player start (the centre counts, `r="14"`). Inside bounds, never inside terrain, centre ~`24` above a solid surface, not over a pit. `fill="#3f8f5f"`. |
| `drop` | `<circle>` | ≥ 1 | Weapon crates fall from here (`r="12"`); place high up. The game picks each crate's weapon. `fill="#c94f7c"`. |
| `collectible` | `<circle>` | ≥ 0 | A pickup point (`r="10"`), `data-item` = one collectible item (§ 4). `point-orb`: point orbs fall from the sky onto it. `dive-reset`: a headbutt reset floats there; a player who spent their headbutt in the air gets it back by flying through it (it returns 2.5 s after use) — hang them in the air between platforms and off edges for headbutt chains. `health`: a health pickup (a candy heart) sits there; a hurt player who touches it gets 1 health chunk back, never above full, and a player at full health passes through and leaves it (it returns 12 s after use) — put a few where fights happen or at the end of a risky route, never on a spawn. `fill="#e0b62c"`. |

Collectible items: `point-orb`, `dive-reset`, `health`.

Example, a health pickup floating ~30 above a ledge: `<circle data-role="collectible" data-item="health" cx="640" cy="330" r="10" fill="#e0b62c"/>`

### Moving parts (optional)

Wrap terrain shapes in `<g data-motion="…">` to move them as one part. Draw the shapes where the part **rests**, in normal absolute coordinates; the motion is relative to that place. Never put `transform` on the `<g>` or on terrain (only an object rect may carry its own `rotate`, § Objects).

`data-motion="<kind> <args> [Ns] [@phase] [pivot] [ccw]"` (any order after the kind):

- `slide dx,dy` — back and forth between rest and rest + `dx,dy`, slowing at both ends. Lift: `slide 0,-160`.
- `path dx,dy dx,dy …` — loops rest → each offset → rest at constant speed.
- `spin` — one full turn per period about the pivot (default `center`), clockwise; `ccw` reverses.
- `swing deg` — pendulum ± `deg` (≤ 180) about the pivot (default `top`).
- `Ns` = seconds per cycle, default `4s`, 1–30. `@f` starts `f` of a cycle ahead (0–1): equal period and phase move in lockstep, `@0.5` moves opposite.
- Pivot = a point of the bounding box of the part's terrain shapes (objects riding it don't count, so a planet ringed with trees spins about the planet's centre): `center` `top` `bottom` `left` `right` `top-left` `top-right` `bottom-left` `bottom-right`.
- Spawns and spinning parts: spawns never ride a part. Anything a spinning part carries (trees too) sweeps a full circle as far out as its farthest point, so put spawns outside that circle (above a planet, higher than its tallest tree) and let players drop onto it; the game skips a spawn while a part covers it.
- Sounds (optional; parts are silent by default): `data-move-sound="<sound id>"` plays as the part passes its fastest point (a woosh: halfway along a slide or path leg, through the bottom of a swing, once per spin); `data-end-sound="<sound id>"` plays at each turning point (both ends of a slide, each path waypoint, each swing extreme). IDs from `data-sound` in § 4; put both on the `<g>`.
- Rules: only terrain moves (spawns, drops and pickups inside stay still); a moving part is made of its material like any terrain (blasts crater `earth` and `cardboard` parts, fire burns `cardboard` parts away, `stone` and `ice` parts stay whole); offsets on multiples of `4`; over the whole cycle the part stays inside bounds, never overlaps other terrain (touching is fine anywhere in the cycle: end a slide flush against a wall to make a crusher; a player caught in a gap under `5.6` units is knocked out, in a wider gap only squeezed) and stays ≥ `14` from spawn centres; its fastest point moves ≤ `340` units/s (slide ≈ 3.14 × length ÷ period, spin ≈ 6.28 × radius ÷ period); at most 16 parts; no nested `data-motion`.

```svg
<g data-motion="slide 0,-160">
  <rect data-role="terrain" x="640" y="560" width="160" height="32" fill="#5a3f7a" />
</g>
<g data-motion="swing 40 3s @0.5" data-end-sound="thud">
  <rect data-role="terrain" x="1000" y="240" width="16" height="200" fill="#5a3f7a" />
  <rect data-role="terrain" x="960" y="440" width="96" height="24" fill="#5a3f7a" />
</g>
```

### Objects (optional)

Place ready-made objects with one `<rect data-role="object">` each. There are two classes:

- **Terrain objects** (trees, sweets): the game builds the object inside the rect from catalog materials, so it behaves like terrain: players stand on it, blasts crater its breakable parts, fire burns its cardboard parts away, cold freezes its trunk and leaves. It never moves (except inside a moving part).
- **Physics objects** (balls): one moving body. It falls, bounces, rolls downhill and rides moving parts; blobs bump it and blasts and headbutts knock it away. Fire and frost always take the whole object (a burning ball sets blobs it touches alight, a frozen one slides). It is never cut or chipped. If it leaves the arena or burns through, it comes back at its spot after 3 s. Players can't stand on it like ground: it gives way.
- **Karts** (a physics object players drive): a blob standing beside a kart presses down to get in and down again to get out; left and right drive, jump hops, and the driver keeps firing its weapon. Other blobs push it, stand on it and blast it; a kart driven fast into a blob knocks off a chunk. Give a kart a flat run of at least 4 kart lengths and keep it out of narrow gaps.

- The object stands on the rect's **bottom centre** and fills its **height**: draw the rect with its bottom edge on a surface. For a terrain object the width is its spread, kept inside the variant's width range below; a physics ball's rect is a square whose side is the ball's diameter, a kart's rect is twice as wide as it is tall (64 × 32).
- `data-kind` — REQUIRED, one kind below. `data-variant` — optional; leave it out for a varied pick. `data-seed` — optional whole number; the same seed gives the same shape. Without a seed every object still differs and looks the same on every load; give the rect an `id` to keep its shape when you add objects before it.
- Sizes outside a kind's height range or a variant's width range are clamped (with a warning). Snap `x`, `y`, `width`, `height` to multiples of `4`; keep `data-cell-size` at `4` so thin branches stay solid.
- Like terrain, later shapes paint over earlier ones: put terrain objects after the ground they stand on. A terrain object inside a `<g data-motion>` moves with that part. Spawns go beside or on top of objects, never inside one; leave a physics object room to roll.
- Rotating a terrain object (optional): objects stand upright by default. To rotate one, add `transform="rotate(a cx cy)"` to the object rect itself (degrees, clockwise, about the point `cx cy`; the only transform allowed). The object is built upright in the rect and the whole object is rotated with it. A physics object ignores the rotation (it turns as it rolls).

- `tree` (Tree, terrain object: solid ground that never moves): height `96`–`480`; default variant `oak`. Variants:
  - `oak` (Round oak): width 0.6–1.2 × height; earth trunk in bark colour (craters, only scorches) under a cardboard canopy in moss (burns away).
  - `pine` (Pine): width 0.35–0.75 × height; earth trunk in bark colour under stacked cardboard needle tiers in mint (burn away).
  - `snowy-pine` (Snowy pine): width 0.35–0.75 × height; a pine with ice caps in frost on each tier (needles touching ice never catch fire).
  - `palm` (Palm): width 0.5–1.1 × height; bending earth trunk in cardboard colour, cardboard fronds in moss and two nuts (burn away).
  - `dead` (Dead tree): width 0.5–1.1 × height; bare cardboard trunk and branches in bark colour: one spark burns the whole tree.
- `ball` (Ball, physics object: moves; keep the rect inside the variant's width range below): height `32`–`96`; default variant `beach`. Variants:
  - `beach` (Beach ball): width 1–1 × height; light and bouncy (half a blob's weight); rolls downhill, rides moving parts, blobs and blasts knock it around; burns as a whole and pops, then comes back.
- `kart` (Kart, physics object: moves; keep the rect inside the variant's width range below): height `32`–`48`; default variant `go-kart`. Variants:
  - `go-kart` (Go-kart): width 2–2 × height; a low open kart on two wheels (2 blobs' weight), springy; a blob presses down beside it to get in and drives it (jump hops), pressing down again gets out; it rams blobs at speed, burns as a whole and pops, then comes back.
- `sweet` (Sweet, terrain object: solid ground that never moves): height `48`–`240`; default variant `lollipop`. Variants:
  - `lollipop` (Lollipop): width 0.42–0.62 × height; a round candy on a stick, both earth: blasts dig into them, fire only scorches them.
  - `candy-cane` (Candy cane): width 0.42–0.6 × height; a striped earth hook: blasts dig into it, blobs can stand on its bend.
  - `candle` (Birthday candle): width 0.16–0.26 × height; cardboard from wick to foot: it burns down.
  - `wafer` (Rolled wafer): width 0.2–0.34 × height; a cardboard roll: it breaks easily and burns away.
  - `cupcake` (Cupcake): width 0.85–1.15 × height; a cardboard cup that burns under earth cream and a cherry that don't.

```svg
<rect data-role="object" data-kind="tree" data-variant="pine" x="800" y="400" width="120" height="208" fill="#5f8f3e" />
<rect data-role="object" data-kind="ball" data-variant="beach" x="1000" y="560" width="48" height="48" fill="#5f8f3e" />
<rect data-role="object" data-kind="kart" data-variant="go-kart" x="1080" y="576" width="64" height="32" fill="#5f8f3e" />
```

### Dressing (optional)

Gives ground a character of its own: an iced donut, a cookie, a strawberry, a field with a face. It is only drawn: players run over it, and each small piece goes when a blast or fire takes the ground from under it.

- One element per pattern, after the terrain it lies on: `<circle data-role="dressing">` with the same `cx`, `cy` and `r` as a round terrain shape (every side of a planet, underneath too), or `<rect data-role="dressing">` whose top edge is the top of a platform (`height` = how deep the pattern may go).
- Lay several on one shape for more: later ones lie on top (icing first, then sprinkles).
- `data-kind`, REQUIRED:
  - `icing`: a glaze with round drips along the ground (default colour `rose`).
  - `sprinkles`: coloured sugar rods just under the surface; lay them after icing (default colour `rose`).
  - `chips`: dark lumps spread half way into the ground (default colour `bark`).
  - `seeds`: rows of small pale drops, like on a strawberry (default colour `cream`).
  - `leaves`: a crown of pointed leaves standing 20 to 34 above the ground (default colour `moss`).
  - `face` (circle only): a face that fills the circle. Its eyes follow the nearest player and it winces when a blast hits its ground. `data-mood`: `happy`, `sleepy`, `grumpy` (sleepy wakes when a player is close). Put it on a planet's unbreakable core, a little larger than the core, with `data-color` = the core's colour. Use light colours: the lines are dark.
- `data-color`: optional, a colour from § 4. `data-seed`: optional whole number, for another arrangement.
- `data-arc="from to"`: optional, circles only: only that part of the rim, in degrees clockwise from the top (`"-40 40"` = a crown on top).
- Not on moving parts.

```svg
<circle data-role="terrain" data-material="earth" data-color="cardboard" cx="460" cy="570" r="190" fill="#c99a62" />
<circle data-role="terrain" data-material="stone" data-color="cream" cx="460" cy="570" r="95" fill="#f1d9b8" />
<circle data-role="dressing" data-kind="icing" data-color="rose" cx="460" cy="570" r="190" fill="none" />
<circle data-role="dressing" data-kind="sprinkles" data-color="rose" cx="460" cy="570" r="190" fill="none" />
<circle data-role="dressing" data-kind="face" data-mood="happy" data-color="cream" cx="460" cy="570" r="100" fill="none" />
```

### Streams (optional)

A river through the open air: a way to travel and a place to fight. The game draws foam and arrows running along it.

- One `<path data-role="stream">` per river, one unbroken line, drawn in the direction it flows. `M L H V C S Q T A Z` all work. End with `Z` for a loop; an open one lets go of its riders at its end, at full speed.
- It carries players at `420` units/s (running is `340`). `data-speed` multiplies that (`0.3`–`2`, default `1`). `stroke-width` `50`–`160`, default `90`. `data-color`: a colour from § 4 (default `frost`; `milk` is a pale one).
- Players get in by jumping or falling into it. They get out with a jump, a headbutt or crouch (drop through); a hard hit knocks them out. Weapon crates and balls that fall in float along, slower than players; bombs and rockets go straight through.
- Keep its middle `85`–`120` above the ground where players should get in: high enough to run under, low enough to jump into.
- Smooth, wide bends (radius `100` or more). Nothing solid in its way: keep trees, sweets and platforms at least half its width plus `20` from its line.
- On a planet level it is the way from planet to planet: a loop past each planet's surface. Keep it far from a drain; the game leaves out a stream that runs past one.
- Put `point-orb`s right on its line, and a `drop` point straight above it, so weapons float by.
- One or two per level.

```svg
<path data-role="stream" data-color="milk" d="M 300 300 C 500 200 700 200 900 300 S 1300 400 1500 300" fill="none" stroke="#e4d9f7" stroke-width="90" />
```

### Planets (optional)

Only for a level with round planets to run around and jump between. Leave `gravity` out of every other level. The background `data-theme="open-space"` (stars all round, no ground) suits it best.

- With at least one `gravity` circle, nothing falls down the page any more: every player is pulled toward the `gravity` circles, all of them together, the near ones most. Players stand, run and jump on every side of a planet, upside down underneath.
- Give each planet a `gravity` circle with the same `cx`, `cy` and `r` as its `terrain` circle. The pull is full at `r` and fades with distance. `data-pull` multiplies it (`0.5` = weak, high jumps).
- Planet radius `80`–`260`. Under about `65` a jump can leave the planet for good. Two to five planets.
- Gaps between planet surfaces `150`–`400`: a jump aimed at the next planet crosses in one to two seconds. Wider gaps still work but the flight gets long: the pull fades with height, so jumps go much higher than on flat ground (§ 5).
- A breakable `earth` crust with a smaller `stone` circle on the same centre (about `0.45` × `r`), listed after it, gives a planet that craters but never disappears. The pull stays when the ground is blasted away.
- Put spawns ~`24` outside a planet's edge on any side, not only on top. Keep planets at least `150` inside `bounds`; no edge eliminates a player close by on such a level, the bottom included.
- Nobody falls out of a planet level: whoever flies off comes back. For a danger, add one `drain` (at most two), `r` `24`–`36`, in the open space between three planets, at least `180` from every planet's surface: the game draws it as a dark star that stardust streams into; players who drift within about `150` of it go down unless they headbutt away in time.
- No spawn or drop point may lead into the drain: something let go there must fall onto a planet. The game leaves out points that don't.
- Weapon crates, point orbs, balls and bombs fall toward the planets too and lie on any side; rockets bend a little on their way past.
- Crates: one `drop` point `100`–`250` above **every** planet's surface, on any side. A crate falls onto the planet that pulls hardest where it appears, and the drop points take turns, so every planet gets its share.
- `point-orb`s go ~`24` above a planet's surface on any side, or out in a gap as a reward for a jump: they come in from outside and stop exactly there. `health` and `dive-reset` pickups work anywhere too.
- Trees and `cardboard` may stand on any side of a planet, and burn there. Draw a tree upright on top of its planet (the bottom edge of its rect at the planet's `cy - r`, centred on `cx`) and turn it to its place with `transform="rotate(a cx cy)"` about the planet's centre (`180` = underneath). Keep spawns, drop points and pickups out of it.
- No karts: the game leaves them out of a level with planets.

```svg
<circle data-role="gravity" cx="460" cy="570" r="200" fill="none" stroke="#8fd6ff" />
<circle data-role="terrain" data-material="earth" cx="460" cy="570" r="200" fill="#c4673f" />
<circle data-role="terrain" data-material="stone" cx="460" cy="570" r="90" fill="#5a3f7a" />
<circle data-role="spawn" cx="460" cy="346" r="14" fill="#3f8f5f" />
<circle data-role="drop" cx="460" cy="190" r="12" fill="#c94f7c" />
<circle data-role="drain" cx="815" cy="850" r="30" fill="#1b1030" />
```

## 4. Valid catalog IDs (v2)

Reference content **by ID only**; IDs are lowercase-kebab. Unknown IDs fall back to the default with a warning.

- `data-material` (behaviour; breakable terrain looks like any slab in the game, so pick colours that tell materials apart):
  - `stone`: never breaks, default; default colour `plum` (`fill="#5a3f7a"`).
  - `earth`: breakable, toughness 1 (a rocket clears ~34 units around the hit); default colour `clay` (`fill="#c4673f"`).
  - `cardboard`: breakable, toughness 0.7 (a rocket clears ~49 units around the hit); default colour `cardboard` (`fill="#c99a62"`).
  - `ice`: never breaks, slippery; default colour `frost` (`fill="#a8cfe6"`).
- `data-color` (looks; any colour on any material, names only, no hex) — use the hex as that shape's `fill`: `plum` `#5a3f7a`, `slate` `#4f6178`, `cardboard` `#c99a62`, `clay` `#c4673f`, `moss` `#5f8f3e`, `mint` `#3aa889`, `frost` `#a8cfe6`, `rose` `#c95a86`, `bark` `#7a5233`, `cream` `#f1d9b8`, `berry` `#b5304e`, `milk` `#e4d9f7`.
- `data-effect`: `none`, `dust-burst`.
- `data-sound`: `none`, `thud`, `crumble`, `thwap`, `clink`, `jump`, `land`, `tumble-bounce`, `dive-launch`, `dive-impact`, `hit`, `elimination`, `rocket-fire`, `explosion`, `pickup`, `respawn`, `round-start`, `round-end`, `torch-start`, `torch-loop`, `fire-crackle`, `burn-out`, `catch-fire`, `steam-hiss`, `freeze-start`, `freeze-loop`, `thaw`, `freeze-solid`, `ice-crack`, `ice-shatter`, `orb-collect`, `kart-idle`, `kart-drive`.
- `data-item` (collectible): `point-orb`, `dive-reset`, `health`; default `point-orb`.
- `data-behavior`: none yet — leave it out.

## 5. Player physics & jump metrics (at `data-gravity="1"`)

With another gravity multiplier `k`, heights and jump gaps scale by about `1 / k`.

- Player collider `28 × 28`; comfortable corridor height `84`+.
- Gravity `1400` units/s², max fall speed `1120`. Run speed `340` units/s.
- Jump: `jumpSpeed 840` → apex ~`252` units in 0.60 s. Easy step up `124`, hard step `212`. Running jump across a flat gap: ~`304` comfortable, ~`408` max.
- Headbutt dive (once per air time, aimed in 16 directions): `900` units/s for `0.25` s (~`225` units) after a `0.1` s windup; jump + dive across a flat gap: ~`620` diving at the top of the jump, ~`712` max with a late dive, ~`904` jumping out of a fast roll (it keeps up to `600` units/s sideways). A gap between those two needs the roll. A head-on dive into a wall bonks (`0.25` s stun).
- Slopes: ground up to `80°` is walked; steeper is a wall (wall slide and wall jump), except a ledge whose top is within `12` units, which the blob pulls itself over at `85` units/s. A blob already on a curve keeps its footing up to `88°`, so round tops can be walked over. Walking speed: `213` up a 30° slope, `160` up 45°, `468` down 30° (run `340`).
- Roll: holding fire through a headbutt rolls on at the dive's `900` units/s; a roll from `900` coasts ~`418` units on the flat, lasts at most `6` s, keeps rolling down slopes steeper than ~`8°` (~`186` units/s down 20°, ~`333` down 30°) and bounces off terrain. A headbutt out of a fast roll launches at up to `1150` units/s (~`288` units of dive). Weapons fired while rolling aim round with the spin, at up to `1.25` turns/s.
- Crouch roll: crouched on the ground, holding one direction for `0.8` s without firing rolls that way at `500` units/s (~`195` units of coast on the flat); a shorter hold only turns and aims.
- Wall slide `220` units/s; wall jump `vx 420`, `vy 720` (~`185` height per kick). Wall-jump chimney width `124`–`224`.
- Ice grip `0.04` (1 = stone): from a run a blob slides ~`482` units to a stop on ice (~`19` on stone), and a roll from `900` coasts ~`4407` on flat ice before its `6` s run out, and keeps rolling down any slope over ~`1°`. Frozen ground grips like ice.
- Leaving a moving part (jump, headbutt or walk off) keeps its velocity, up to `340` units/s: a jump off a lift rising at full speed peaks ~`497` units up instead of ~`252`.
- A headbutt that hits a player pushes it like a direct rocket hit (`566` units/s) and pops the diver up ~`118` units; a glancing hit on terrain just ends the dive.
- `rocket-launcher`: 6 shots, blast power `50` → reach `64`, push `1080` units/s at the centre, crater `34` at toughness 1 (crater = this ÷ toughness), recoil `200`.
- `homing-launcher`: 3 shots, blast power `50` → reach `64`, push `1080` units/s at the centre, crater `34` at toughness 1 (crater = this ÷ toughness), recoil `120`.
- A hit player gets `55`% of that push (`594` units/s at the centre); the shooter's own rocket jump gets all of it.
- Rocket jump (no self-damage): a point-blank blast under a standing player lifts ~`417` units, ~`585` with the shot's recoil.
- Homing missiles fly `480` units/s and turn slowly: open spaces make them dodgeable, tight corridors make them deadly.
- `torch`: `3` s of flame held on fire, a `84`-unit cone that lights cardboard and lightly pushes players; no blast, no crater. Fire spreads through touching cardboard at `13` units/s, each bit burns `7.5` s and is gone; it never crosses air, flows around stone, stops at earth, and cardboard touching ice never catches. Cardboard bridges and towers become timed hazards with a torch in the drop list.
- `freeze-ray`: `3` s of beam held on fire, `180` units long and ±14° wide, a light push; it freezes ground at `3600` units² per second (a full charge ≈ `10800` units²: a round patch ~`59` units in radius) and the ice thaws after `8` s or at once under the torch. A blob held in the beam `0.5` s (`1` s crouching, `0.25` s on ice or frozen ground) is frozen `2.5` s and slides with `0.15` grip; a hit on the block takes `1` chunk more. Chill slows the run up to `60`% and holds `1.5` s after the beam leaves, so short sweeps add up.
- Match: up to 4 players, 180 s by default; respawn after 2 s at a spawn.

## 6. Pre-output validation checklist

1. One root `<svg id="level" data-level-format="2" viewBox="0 0 W H" data-title="…">`, viewBox starting at `0 0`.
2. Exactly one `<rect data-role="bounds">`, inside the viewBox, a bit larger than the terrain.
3. At least one `terrain` shape; every terrain shape's `data-material` and `data-color` are IDs from § 4 (or left out).
4. ≥ 4 `spawn` circles inside bounds, not inside terrain, centre ~`24` above a surface.
5. ≥ 1 `drop` circle inside bounds, high up.
6. `collectible` circles (optional) inside bounds with a `data-item` from § 4.
7. Only rect / polygon / circle carry `data-role` (a `stream` is a `<path>`); no other `<path>`, no `transform`, no units; terrain snapped to multiples of `4`.
8. Every shape has a `fill`; every route in the map request is reachable with the metrics in § 5.
9. Each `<g data-motion>` holds only terrain (and objects) and follows the moving-part rules in § 3.
10. Each `object` rect (optional) has a `data-kind` from § 3 Objects, its bottom edge on a surface, and comes after that ground.
11. Only a planet level has `gravity` circles, each on the same centre and radius as its planet's `terrain` circle, and a `drop` point above every planet (§ Planets).
12. A `drain` (planet level only) lies in open space, with no spawn or drop point near it.
13. Each `dressing` (optional) has a `data-kind` from § 3 Dressing and the same centre and radius (or top edge) as the ground it lies on, and comes after it.
14. Each `stream` (optional) is one smooth `<path>` with nothing solid in its way and no drain near it.

Smallest valid level (shape reference only; build the map from § 7):

```html
<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>Tiny Box — Bompers level</title></head>
  <body>
    <svg id="level" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" data-level-format="2" data-title="Tiny Box">
      <rect data-role="bounds" x="0" y="0" width="1200" height="800" fill="none" stroke="#d24b3a" />
      <rect data-role="terrain" data-material="stone" x="240" y="560" width="720" height="64" fill="#5a3f7a" />
      <circle data-role="spawn" cx="320" cy="536" r="14" fill="#3f8f5f" />
      <circle data-role="spawn" cx="520" cy="536" r="14" fill="#3f8f5f" />
      <circle data-role="spawn" cx="680" cy="536" r="14" fill="#3f8f5f" />
      <circle data-role="spawn" cx="880" cy="536" r="14" fill="#3f8f5f" />
      <circle data-role="drop" cx="600" cy="80" r="12" fill="#c94f7c" />
    </svg>
  </body>
</html>
```

## 7. Map request

Describe your map here: a name, the size, the theme and flow, where the platforms, breakable parts, spawns, drops and pickups go, and anything special you want.
