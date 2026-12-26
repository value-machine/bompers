# Decisions: planet-decor

The owner gave full creative freedom for this lap; every pick below is the agent's.

| ID | What | Status | Pick | By | Why |
|---|---|---|---|---|---|
| D1 | how ground is decorated | closed | a role `dressing`: patterns of small pieces lying on the ground, looks only, each going with the ground under it | agent | terrain in another colour is drawn in steps of 4 units, far too coarse for sprinkles; a picture with a mask would cost a redraw per crater |
| D2 | the idea nobody expects | closed | planets have faces: they watch the nearest blob and wince when blasted; happy, sleepy or grumpy | agent | a planet becomes somebody, and every blast gets a reaction |
| D3 | what stands on the planets | closed | an object kind `sweet`: lollipop, candy cane, candle, wafer, cupcake; solid parts are ordinary earth or cardboard, stripes and swirls are dressing | agent | they crater and burn with no code of their own; candles and wafers burn, the rest does not |
| D4 | theme | closed | a breakfast galaxy: donut, cookie, strawberry | agent | the candy look of the game, and each planet is known at a glance |
| D5 | transport | closed | a river of milk past every planet, "the Milky Way" | agent | one transport that is also a place to fight in, and that carries whatever falls into it |
| D6 | two new colours | closed | `cream` and `berry` in the catalog | agent | icing, wax and strawberry had no swatch; berry stays well away from player 1's tomato |
| D7 | near miss on the computer-player bar | closed | 12 rounds per skill; if exactly one number misses by at most 5 %, 48 more rounds at that skill, all 60 pooled, bar unchanged; anything else fails | agent, before any round was played | fixed beforehand, as the orchestrator asked |
| D8 | the river is an object of its own | closed | role `stream`: a path that carries blobs, crates and balls; `stroke-width` is its width | agent | named for what it does; any browser already shows the width |
| D9 | what floats | closed | crates and balls at 0.6 of a rider's speed, frozen blobs like riders; bombs and rockets go through | agent | a rider can catch a weapon; a floating bomb would never go off and hold up the bomb rain |
| D10 | crates may not stay in it | closed | a crate sinks after 8 s afloat and lies on the ground as ever | agent, on the orchestrator's note | only two crates may be out at once: two in a loop would leave the planets without weapons |
| D11 | riding is a risk | closed | no protection, a steady line and speed, and any hard hit knocks a rider out | agent, on the orchestrator's note | whoever stays in is an easy target |
| D12 | getting in sounds like landing | closed | the landing's sound and squash, plus drops | agent | no new sound without the owner; a splash of its own can come later |
| D13 | people first | closed | Milky Way opens for people only; computers follow in the next PR once they ride the river and meet the bar | agent, as the orchestrator set out | the level need not wait for it |
| D14 | layout | closed | the river loops round the outside of all three planets (8.5 s a lap); the middle stays open, with the sweets and a headbutt reset | agent | you ride round, or dare the jump straight across; sweets give cover only where no river helps you |
| D15 | no drain | closed | none on this level | agent | the river is the danger here: riders are easy targets, and nobody is carried into a hole |
| D16 | how computers ride | closed | a point every 112 units along a stream is a place on their map, with the way on and the ways out as links; a forecast knows the flow and ends as a ride | agent | the same shape as headbutt resets: no rules for this level |
| D17 | the rounds that count | closed, before they were played | seeds 3201–3212 per skill; for a near miss (D7) seeds 3301–3348 | agent | tuning used 3001–3004 and 3101–3110 |
| D18 | open to computers | closed | the bar is met at 0.2, 0.5 and 0.85 without the extra rounds | measured | numbers in `bot-soak/README.md` |
