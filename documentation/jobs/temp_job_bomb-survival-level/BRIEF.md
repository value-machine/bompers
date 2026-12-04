# Brief — Bomb survival: the first world's survival level

Task: Concept (not ready for dev): bomb survival mode · Lap: temp_job_bomb-survival-level · Harness: v0.45.0

## Problem
Players have only the timed versus round; the owner wants a competitive bomb-survival level (their LBP levels: bombs fall from the sky, the level breaks down, the longest survivor wins), starting with one level in the first world.

## Success check
On the survival level, bombs start falling at round start and fall faster over time; each blast craters the terrain and knocks a chunk off a blob it hits; a player who loses all lives is out for the rest of the round; the round ends when one player (or none) is left, and the result banner ranks players by time survived.

## In scope
- One built-in survival level file in `public/levels/` for the meadow world (`data-theme` meadow, D1), mostly breakable layers over a small unbreakable core.
- Survival round rules, switched on by the level file (root attribute, documented in `LEVEL_FORMAT.md`): per-player lives (stocks), out for the round when spent, last blob standing ends the round, score = seconds survived (D2–D4).
- Falling bombs: spawned above the level bounds across their width (D11), falling under gravity, exploding on contact with terrain or a blob through combat's existing `explode` (rocket-sized blast), with a landing tell (D5).
- Weapons as in versus: crates from the level's drop points, limited by its `data-weapons` (D8); 3 lives of 4 chunks each (D10).
- A ramp in waves: every 30 s a "Wave N!" banner and a higher bomb rate, 3 s calm between waves (D6, D9).
- HUD: a "×N" lives badge by each player emblem and seconds survived in place of the score; no round timer on this level (D9).
- Bomb look: candy bomb (ink outline, sparking fuse) with a dashed landing ring that shrinks onto the landing spot (D9); blast juice per `GAME_JUICE.md` tiers (rocket blast reused). Bomb sounds: whistle needs an owner listen first (DESIGN_LANGUAGE § 8) — reuse the existing blast sound this lap, whistle is a follow-up.

## Out of scope
- Will NOT do: fire / frost / cluster bombs (element bombs reusing torch and freeze-ray effects) — deferred to lap 2.
- Will NOT do: teaching survival in the level prompt / level kit and the level builder — deferred by the owner ("later also becomes available in the level builder"), follow-up task.
- Will NOT do: a lobby mode switch or survival on other levels; co-op / shared lives; near-miss scoring; a world / world-select structure.
- Will NOT touch: the versus round on every other level (timer, kill scoring, respawn rules) — unchanged.

## Edges
| Feature area | Loop today | Hook point | Ride / new |
|---|---|---|---|
| level-file / level | importer reads root attrs (`data-theme`, `data-weapons`) into `LevelDefinition` | new root attrs for the round rule and bomb sky | ride |
| match | `stepMatchRules` respawn queue, `roundTimer`, `roundWinners`, HUD timer card | wires survival + bombs; `canRespawn` hook; round end branch; HUD lives badge, seconds, wave banner | ride (largest change) |
| survival | Not found | new bounded concept: lives, out, seconds survived, last standing | new |
| combat | `explode(ctx, blast)` damages, pushes, craters (internal) | export `explode`; nullable blast owner, source `bomb` | ride |
| bombs | Not found | new bounded concept: waves, spawns, fall, contact, landing ring; step 3i after combat | new |
| shared config / types / utils | tunables, palette, `easing`, `shapeGeometry`, `seededRandom` | `match.survival`, `bombs` tunables, palette `bomb`; `dropMotion` (A1), `nextRandom`, `settlePopScale`, `squareAround` (shared at the third copy) | ride (absorbed at build / check) |
| player, collectibles, fixed-pickups | own capped gravity, drop timer, square touch boxes | now use the shared `fallSpeed`, `tickDropTimer`, `squareAround` (code-style F2 extractions) | ride (absorbed at build / check) |
| effects | reads explosion events | `byPlayerSlot` may be null | ride |
| collectibles | sky crates fall from drop points | pattern to mirror for falling bodies (not shared code unless a 2nd/3rd copy appears, code-style F2) | ride (read only) |
| sound | explosion cue from events | null blast owner; wave-start cue reuses a sound (D12) | ride |
| level-file built-in list + public/levels | 10 levels | + `bomb-meadow.html` | new file |

Overrun rule (skill-loop D51): a diff that touches a feature area **not** in this table stops the lap.

## Size
M — one new feature (bombs), a mode branch through match rules and HUD, an importer attribute, one level; blast, crater, push and elimination are reused.
Cut into laps: lap 2 "Bomb survival: element bombs (fire, frost, cluster)"; lap 3 "Bomb survival in the level prompt and builder"; later "Bomb survival levels for the other worlds". Added to the backlog by the orchestrator.

## Decisions
DECISIONS.md D1–D15. Plan: DEVELOPMENT_PLAN.md.
