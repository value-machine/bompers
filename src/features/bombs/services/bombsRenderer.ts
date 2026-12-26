import { Container, Graphics } from "pixi.js";
import { GAME_PALETTE } from "@/shared/config/gamePalette";
import { syncDisplayById } from "@/shared/utils/displaySync";
import { outlineWidth } from "@/shared/utils/outlineWidth";
import type { GameTunables } from "@/shared/types/gameTunables.types";
import { bodyTurn, downAt, fromBody } from "@/shared/utils/localDown";
import type { TerrainGrid } from "@/features/arena/api/arenaApi";
import { gapBelow } from "@/features/turned-terrain/api/turnedTerrainApi";
import type { Bomb } from "@/features/bombs/types/bombs.types";

/**
 * Falling-bomb layers (owner, bomb-survival-level D9 pick 1A; GAME_JUICE § 6): a candy bomb with
 * an ink outline, a gloss and a sparking fuse, and a dashed ring on the ground below it that
 * shrinks onto the landing spot as the bomb nears it (the tell). Render only. Reduced motion keeps
 * the ring (gameplay information) and holds the spark steady.
 */
export interface BombsView {
  rings: Graphics;
  bombs: Container;
  sprites: Map<number, Container>;
}

/** What one render frame of the bombs reads from the match. */
export interface BombsFrame {
  bombs: readonly Bomb[];
  /** Bomb touch box, world units (`bombs.size`). */
  size: number;
  terrain: TerrainGrid;
  /** Where down is (`downAt`). */
  world: GameTunables["world"];
  zoom: number;
  timeSeconds: number;
  reducedMotion: boolean;
}

/** The ring's widest radius, in bomb sizes, when the bomb is `RING_FAR` or more above the ground. */
const RING_WIDE = 2.4;
const RING_FAR = 600;
const RING_FLATTEN = 0.3;
const RING_DASHES = 14;
/** Fuse spark flicker, changes per second (render only). */
const SPARK_HZ = 10;

/** The two bomb layers (landing rings under the bombs) the match adds to its world. */
export function createBombsView(): BombsView {
  return {
    rings: new Graphics({ label: "bomb rings" }),
    bombs: new Container({ label: "bombs" }),
    sprites: new Map(),
  };
}

interface BombSprite extends Container {
  spark: Graphics;
}

function drawBomb(size: number, width: number): BombSprite {
  const r = size / 2;
  const root = new Container() as BombSprite;
  const body = new Graphics()
    .circle(0, 0, r)
    .fill(GAME_PALETTE.bomb.body)
    .stroke({ width: width * 2, color: GAME_PALETTE.ink, alignment: 1 });
  const gloss = new Graphics()
    .ellipse(-r * 0.32, -r * 0.36, r * 0.26, r * 0.18)
    .fill({ color: GAME_PALETTE.gloss, alpha: 0.7 });
  const fuse = new Graphics()
    .moveTo(r * 0.45, -r * 0.8)
    .quadraticCurveTo(r * 0.95, -r * 1.5, r * 0.62, -r * 1.85)
    .stroke({ width: width * 1.4, color: GAME_PALETTE.bomb.fuse, cap: "round" });
  const spark = new Graphics().circle(0, 0, r * 0.3).fill(GAME_PALETTE.gloss);
  spark.position.set(r * 0.62, -r * 1.95);
  root.addChild(fuse, body, gloss, spark);
  return Object.assign(root, { spark });
}

function placeBomb(sprite: BombSprite, bomb: Bomb, frame: BombsFrame): void {
  sprite.position.set(bomb.x, bomb.y);
  sprite.rotation = bodyTurn(downAt(frame.world, bomb));
  const hot = !frame.reducedMotion && Math.floor(frame.timeSeconds * SPARK_HZ) % 2 === 0;
  sprite.spark.tint = hot ? GAME_PALETTE.bomb.sparkHot : GAME_PALETTE.bomb.spark;
}

/** One dashed ellipse on the ground below a bomb, shrinking as the bomb gets close. */
function drawRing(rings: Graphics, bomb: Bomb, frame: BombsFrame & { width: number }): void {
  const half = frame.size / 2;
  const down = downAt(frame.world, bomb);
  const at = { x: bomb.x + down.x * half, y: bomb.y + down.y * half };
  const gap = gapBelow(frame.terrain, { at, down, width: 2, range: RING_FAR * 4 });
  if (gap === null) return;
  const near = 1 - Math.min(1, gap / RING_FAR);
  const rx = half + (half * RING_WIDE - half) * (1 - near) + half * 0.4;
  const ry = rx * RING_FLATTEN;
  /** A point of the ring at `turn`, lying along the ground. */
  const rim = (turn: number): [number, number] => {
    const v = fromBody(down, { x: rx * Math.cos(turn), y: gap + ry * Math.sin(turn) });
    return [at.x + v.x, at.y + v.y];
  };
  for (let i = 0; i < RING_DASHES; i += 1) {
    const from = (i / RING_DASHES) * Math.PI * 2;
    const to = from + (Math.PI / RING_DASHES) * 1.1;
    rings.moveTo(...rim(from));
    for (let a = from; a <= to; a += 0.08) rings.lineTo(...rim(a));
  }
  rings.stroke({ width: frame.width * 1.5, color: GAME_PALETTE.bomb.ring, cap: "round" });
}

/** Matches the bomb sprites and the landing rings to the falling bombs. */
export function syncBombsView(view: BombsView, frame: BombsFrame): void {
  const outline = outlineWidth("prop", frame.zoom);
  syncDisplayById(view.sprites, view.bombs, {
    list: frame.bombs,
    key: (bomb) => bomb.id * 1000 + outline.step,
    create: () => drawBomb(frame.size, outline.width),
    place: (sprite, bomb) => placeBomb(sprite as BombSprite, bomb, frame),
  });
  view.rings.clear();
  const ringFrame = { ...frame, width: outline.width };
  for (const bomb of frame.bombs) drawRing(view.rings, bomb, ringFrame);
}
