import { Container, Graphics, GraphicsContext } from "pixi.js";
import { GAME_PALETTE } from "@/shared/config/gamePalette";
import { inkColor } from "@/shared/utils/debugInk";
import { BLAST_PUFFS, blastPose, type BlastPose } from "@/features/effects/services/blastPose";

/**
 * Draws the shared explosion (`blastPose.ts`, the "Popcorn cloud") for every blast, whatever set
 * it off. A blast is two sprites: the `back` one under the players (flash, hub, hearts, core and
 * the even puffs) and the `front` one over them (the odd puffs), so a blob in a blast stands
 * inside the cloud, not in front of it (owner, explosion-visual D5).
 *
 * Built for many blasts at once: every disc is one shared unit circle, so a sprite is created
 * once and each frame only sets positions, scales and tints.
 *
 * The outline is the game's ink line (DESIGN_LANGUAGE § 3): each group draws all its discs in
 * ink first, one outline width bigger, then the colours on top, so the puffs of a group share
 * one silhouette line. The width follows the zoom each frame, as it is only a scale.
 */
const UNIT_DISC = new GraphicsContext().circle(0, 0, 1).fill(0xffffff);

export type BlastSide = "back" | "front";

export interface BlastLook {
  radius: number;
  /** Varies the puffs per blast (the event's `seq`). */
  seed: number;
}

export interface BlastFrame {
  age: number;
  /** Visible ink width in world units (`outlineWidth("effect", zoom)`). */
  outline: number;
  /** Reduced motion halves the flash (GAME_JUICE § 1.6). */
  reducedMotion: boolean;
}

const disc = (parent: Container, tint: number): Graphics => {
  const graphics = new Graphics(UNIT_DISC);
  graphics.tint = tint;
  parent.addChild(graphics);
  return graphics;
};

function setDisc(graphics: Container, at: { x: number; y: number }, radius: number): void {
  graphics.visible = radius > 0.01;
  if (!graphics.visible) return;
  graphics.position.set(at.x, at.y);
  graphics.scale.set(radius);
}

const CENTRE = { x: 0, y: 0 };

/** The ink disc under a colour disc: one outline width bigger, and gone when the disc is. */
const inkRadius = (radius: number, outline: number): number =>
  radius > 0.01 ? radius + outline : 0;

/** Which puffs of the pose a side draws. */
const puffsOf = (side: BlastSide): number[] =>
  Array.from({ length: BLAST_PUFFS }, (_, index) => index).filter(
    (index) => (index % 2 === 1) === (side === "front")
  );

/**
 * Child order of a sprite: [ink per puff] [ink hub] [fill per puff] [fill hub] [heart per puff
 * of the whole blast] [core] [flash ink] [flash]. The front side has only the first two groups'
 * puffs.
 */
export function createBlastSprite(side: BlastSide): Container {
  const root = new Container({ label: `blast-${side}` });
  const ink = inkColor("other");
  const { outer, mid, core } = GAME_PALETTE.explosion;
  const puffs = puffsOf(side).length;
  for (let i = 0; i < puffs; i += 1) disc(root, ink);
  if (side === "front") {
    for (let i = 0; i < puffs; i += 1) disc(root, outer);
    return root;
  }
  disc(root, ink);
  for (let i = 0; i <= puffs; i += 1) disc(root, outer);
  for (let i = 0; i < BLAST_PUFFS; i += 1) disc(root, mid);
  disc(root, core);
  disc(root, ink);
  disc(root, GAME_PALETTE.hitFlash);
  return root;
}

function placePuffs(
  root: Container,
  side: BlastSide,
  at: { pose: BlastPose; outline: number }
): number {
  const { pose, outline } = at;
  const indices = puffsOf(side);
  const fillStart = indices.length + (side === "back" ? 1 : 0);
  const tint = pose.smoke ? GAME_PALETTE.smoke : GAME_PALETTE.explosion.outer;
  indices.forEach((puffIndex, i) => {
    const puff = pose.puffs[puffIndex]!;
    setDisc(root.children[i]!, puff, inkRadius(puff.radius, outline));
    const fill = root.children[fillStart + i]!;
    fill.tint = tint;
    setDisc(fill, puff, puff.radius);
  });
  return fillStart + indices.length;
}

function placeFlash(
  discs: Container[],
  flash: { radius: number; outline: number; dim: boolean }
): void {
  const [ink, fill] = discs as [Container, Container];
  setDisc(ink, CENTRE, inkRadius(flash.radius, flash.outline));
  setDisc(fill, CENTRE, flash.radius);
  ink.alpha = fill.alpha = flash.dim ? 0.5 : 1;
}

/** Poses one side's sprite of a blast for this frame. */
export function placeBlastSprite(
  root: Container,
  side: BlastSide,
  blast: BlastLook & BlastFrame
): void {
  const pose = blastPose(blast.age, blast);
  const { outline } = blast;
  let next = placePuffs(root, side, { pose, outline });
  if (side === "front") return;
  const hubInk = root.children[puffsOf(side).length]!;
  setDisc(hubInk, CENTRE, inkRadius(pose.hub, outline));
  setDisc(root.children[next]!, CENTRE, pose.hub);
  next += 1;
  pose.puffs.forEach((puff, i) => setDisc(root.children[next + i]!, puff.heart, puff.heart.radius));
  next += BLAST_PUFFS;
  setDisc(root.children[next]!, CENTRE, pose.core);
  placeFlash(root.children.slice(next + 1), {
    radius: pose.flash,
    outline,
    dim: blast.reducedMotion,
  });
}
