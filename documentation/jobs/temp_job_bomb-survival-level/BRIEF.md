# Brief — Bomb survival: the first world's survival level

Task: Concept (not ready for dev): bomb survival mode · Lap: temp_job_bomb-survival-level · Harness: v0.45.0

## Problem
Players have only the timed versus round; the owner wants a competitive bomb-survival level (their LBP levels: bombs fall from the sky, the level breaks down, the longest survivor wins), starting with one level in the first world.

## Success check
On the survival level, bombs start falling at round start and fall faster over time; each blast craters the terrain and knocks a chunk off a blob it hits; a player who loses all lives is out for the rest of the round; the round ends when one player (or none) is left, and the result banner ranks players by time survived.

## In scope
- One built-in survival level file in `public/levels/` for the meadow world (`data-theme` meadow, D1), mostly breakable layers over a small unbreakable core.
- Survival round rules, switched on by the level file (root attribute, documented in `LEVEL_FORMAT.md`): per-player lives (stocks), out for the round when spent, last blob standing ends the round, score = seconds survived (D2–D4).
- Falling bombs: spawned from a sky band, falling under gravity, exploding on contact with terrain, a blob or a physics object through combat's existing `explode` (rocket-sized blast), with a landing tell (D5).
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
| match | `stepMatchRules` respawn queue, `roundTimer`, `roundWinners`, HUD timer card | survival rules: lives, out-for-good, last-standing end, time score; HUD lives | ride (largest change) |
| combat | `explode(ctx, blast)` damages, pushes, craters | bombs call it with a blast | ride |
| hazards (bombs) | Not found | new bounded concept: bomb spawner, fall, contact, tell; step slot next to collectibles | new |
| collectibles | sky crates fall from drop points | pattern to mirror for falling bodies (not shared code unless a 2nd/3rd copy appears, code-style F2) | ride (read only) |
| sound / effects | blast sound + juice exist | bomb whistle + tell per pick | ride |
| public/levels | 10 levels | + 1 survival level | new file |

Overrun rule (skill-loop D51): a diff that touches a feature area **not** in this table stops the lap.

## Size
M — one new feature (bombs), a mode branch through match rules and HUD, an importer attribute, one level; blast, crater, push and elimination are reused.
Cut into laps: lap 2 "Bomb survival: element bombs (fire, frost, cluster)"; lap 3 "Bomb survival in the level prompt and builder"; later "Bomb survival levels for the other worlds". Added to the backlog by the orchestrator.

## Decisions
DECISIONS.md D1–D10.
