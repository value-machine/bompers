import { Container, Graphics, Text } from "pixi.js";
import { GAME_PALETTE } from "@/shared/config/gamePalette";
import type { Rect, Vec2 } from "@/shared/types/gameGeometry.types";
import { popInScale } from "@/shared/utils/easing";
import { GAME_FONT_FAMILY } from "@/shared/utils/gameFont";
import { inkStroke } from "@/shared/utils/outlineWidth";
import { healthRowTop } from "@/features/combat/api/combatApi";
import type { PlayerState } from "@/features/player/api/playerApi";
import {
  placeBubbles,
  rectsOverlap,
  type BubblePlace,
  type BubbleWish,
} from "@/features/move-hints/services/bubbleLayout";
import type { MoveHint } from "@/features/move-hints/types/moveHints.types";

/**
 * Key bubbles over the players' own blobs (owner pick 1A, teaching-bubbles D1): a cream bubble in
 * the ink line with white key caps, what they do, and a tail to the blob. Drawn in screen px like
 * the HUD, so the letters keep their size however far the camera zooms out; the match renderer
 * puts the layer between the world and the HUD. Colours are the canvas's own (match-rules D7).
 */
export interface MoveHintsView {
  root: Container;
  /** Under every bubble, so a long tail of a stacked bubble never crosses another one's text. */
  tails: Container;
  bodies: Container;
  bubbles: Map<number, Bubble>;
}

interface Bubble {
  /** The hint it was drawn for; another hint gets a new bubble. */
  key: string;
  body: Container;
  tail: Graphics;
  /** Unscaled size of the box. */
  size: { w: number; h: number };
  /** Seconds since it appeared, and since it started to go (null = staying). */
  age: number;
  leaving: number | null;
  /** The blob it points at, as last seen in play, screen px. */
  anchor: Pick<BubbleWish, "x" | "headY" | "feetY">;
  /** Box top relative to the anchor's `headY`; eases, so a change in the stack glides. */
  lift: number | null;
  alpha: number;
  tailShape: string;
}

export interface MoveHintsFrame {
  hints: readonly MoveHint[];
  /** Players in play. */
  players: readonly PlayerState[];
  /** The world container as placed this frame (camera and shake). */
  world: { position: Vec2; scale: Vec2 };
  viewport: { width: number; height: number };
  /** Height at the top the HUD's cards take, screen px. */
  topInset: number;
  /** Render frame length, seconds. */
  dt: number;
}

/** The width the sizes below are drawn for, as the HUD's (DESIGN_LANGUAGE § 7). */
const DESIGN_WIDTH = 1280;
const BUBBLE = { h: 44, radius: 16, padding: 11, outline: 2.5, font: 20, gap: 6 };
const CAP = { h: 28, radius: 7, padding: 7, outline: 1.5, gap: 6 };
const TAIL = { length: 14, halfWidth: 8 };
/** Least distance to the screen edge. */
const EDGE = 8;
/** Pop in and out (GAME_JUICE `squash` window); out is the lost heart's pop. */
const POP = { seconds: 0.15, outScale: 1.3 };
/** How see-through a bubble is while it lies over someone else's blob, and how fast it gets there. */
const OVER_BLOB = { alpha: 0.4, fadeSeconds: 0.15 };
/** Time constant of the glide to a new place in the stack, seconds. */
const GLIDE_SECONDS = 0.05;

export function createMoveHintsView(): MoveHintsView {
  const root = new Container({ label: "move-hints" });
  const tails = new Container({ label: "bubble-tails" });
  const bodies = new Container({ label: "bubbles" });
  root.addChild(tails, bodies);
  return { root, tails, bodies, bubbles: new Map() };
}

const label = (text: string, weight: "600" | "700"): Text => {
  const view = new Text({
    text,
    style: {
      fontFamily: GAME_FONT_FAMILY,
      fontSize: BUBBLE.font,
      fontWeight: weight,
      fill: GAME_PALETTE.ink,
    },
  });
  view.anchor.set(0, 0.5);
  return view;
};

/** Ink first, fill on top: only the outer half of the line shows (DESIGN_LANGUAGE § 3). */
const inkedBox = (
  g: Graphics,
  box: Rect & { radius: number; outline: number; fill: number }
): Graphics =>
  g
    .roundRect(box.x, box.y, box.w, box.h, box.radius)
    .stroke(inkStroke(box.outline))
    .roundRect(box.x, box.y, box.w, box.h, box.radius)
    .fill(box.fill);

/** The caps and words in a row from 0,0 to the right, and the boxes the caps need. */
function drawContent(hint: MoveHint): { content: Container; caps: Rect[]; width: number } {
  const content = new Container();
  let x = 0;
  const caps = hint.keys.map((key): Rect => {
    const text = label(key, "700");
    const w = Math.max(CAP.h, text.width + CAP.padding * 2);
    const cap = { x, y: -CAP.h / 2, w, h: CAP.h };
    text.position.set(x + (w - text.width) / 2, 0);
    content.addChild(text);
    x += w + CAP.gap;
    return cap;
  });
  const words = label(hint.words, "600");
  words.position.set(x, 0);
  content.addChild(words);
  return { content, caps, width: x + words.width };
}

/** The bubble's box with its caps and words, centred on 0,0. */
function drawBody(hint: MoveHint): Pick<Bubble, "body" | "size"> {
  const { content, caps, width } = drawContent(hint);
  const size = { w: width + BUBBLE.padding * 2, h: BUBBLE.h };
  const box = { x: -size.w / 2, y: -size.h / 2, ...size };
  content.x = box.x + BUBBLE.padding;
  const shapes = inkedBox(new Graphics(), {
    ...box,
    radius: BUBBLE.radius,
    outline: BUBBLE.outline,
    fill: GAME_PALETTE.hud.card,
  });
  for (const cap of caps) {
    inkedBox(shapes, {
      ...cap,
      x: content.x + cap.x,
      radius: CAP.radius,
      outline: CAP.outline,
      fill: GAME_PALETTE.keyCap,
    });
  }
  const body = new Container();
  body.addChild(shapes, content);
  return { body, size };
}

const hintKey = (hint: MoveHint): string => [hint.playerId, hint.move, ...hint.keys].join("|");

function addBubble(view: MoveHintsView, hint: MoveHint): void {
  const { body, size } = drawBody(hint);
  const tail = new Graphics();
  view.bodies.addChild(body);
  view.tails.addChild(tail);
  view.bubbles.set(hint.slot, {
    key: hintKey(hint),
    body,
    tail,
    size,
    age: 0,
    leaving: null,
    anchor: { x: 0, headY: 0, feetY: 0 },
    lift: null,
    alpha: 1,
    tailShape: "",
  });
}

/** Ages the bubbles, starts the pop-out of those no longer asked for, and adds the new ones. */
function matchHints(view: MoveHintsView, hints: readonly MoveHint[], dt: number): void {
  const wanted = new Map(hints.map((hint) => [hint.slot, hint]));
  for (const [slot, bubble] of view.bubbles) {
    const hint = wanted.get(slot);
    bubble.age += dt;
    if (bubble.leaving !== null) bubble.leaving += dt;
    else if (!hint || hintKey(hint) !== bubble.key) bubble.leaving = 0;
    if (bubble.leaving === null || bubble.leaving < POP.seconds) continue;
    bubble.body.destroy({ children: true });
    bubble.tail.destroy();
    view.bubbles.delete(slot);
  }
  for (const [slot, hint] of wanted) if (!view.bubbles.has(slot)) addBubble(view, hint);
}

const popScale = ({ age, leaving }: Bubble): number =>
  leaving === null
    ? popInScale(age / POP.seconds)
    : POP.outScale * Math.max(0, 1 - leaving / POP.seconds);

/** A wedge from the bubble to `0,0`, the point at the blob; redrawn only when its shape changed. */
function drawTail(bubble: Bubble, base: Vec2, scale: number): void {
  const shape = `${Math.round(base.x)}:${Math.round(base.y)}:${scale.toFixed(3)}`;
  if (bubble.tailShape === shape) return;
  bubble.tailShape = shape;
  const half = TAIL.halfWidth * scale;
  const wedge = [base.x - half, base.y, base.x + half, base.y, 0, 0];
  bubble.tail
    .clear()
    .poly(wedge)
    .stroke(inkStroke(BUBBLE.outline * scale))
    .poly(wedge)
    .fill(GAME_PALETTE.hud.card);
}

/** Glides the bubble toward its place in the stack; returns the box as shown this frame. */
function glideTo(bubble: Bubble, box: Rect, dt: number): Rect {
  const goal = box.y - bubble.anchor.headY;
  const from = bubble.lift ?? goal;
  bubble.lift = from + (goal - from) * (1 - Math.exp(-dt / GLIDE_SECONDS));
  return { ...box, y: bubble.anchor.headY + bubble.lift };
}

/** Fades toward see-through while the bubble covers someone else's blob, and back. */
function fadeOver(bubble: Bubble, covers: boolean, dt: number): void {
  const step = dt / OVER_BLOB.fadeSeconds;
  const target = covers ? OVER_BLOB.alpha : 1;
  bubble.alpha += Math.max(-step, Math.min(step, target - bubble.alpha));
}

/** The tail from the shown box to the bubble's own blob. */
function placeTail(bubble: Bubble, shown: Rect, at: { below: boolean; scale: number }): void {
  const { anchor, tail } = bubble;
  const tip = { x: anchor.x, y: at.below ? anchor.feetY : anchor.headY };
  const inset = (BUBBLE.radius + TAIL.halfWidth) * at.scale;
  const baseX = Math.max(shown.x + inset, Math.min(shown.x + shown.w - inset, tip.x));
  const baseY = at.below ? shown.y : shown.y + shown.h;
  tail.alpha = bubble.alpha;
  tail.position.set(tip.x, tip.y);
  tail.scale.set(popScale(bubble));
  drawTail(bubble, { x: baseX - tip.x, y: baseY - tip.y }, at.scale);
}

/** Puts one bubble at its place in the stack, its tail on its blob. */
function placeBubble(
  bubble: Bubble,
  { box, below }: BubblePlace,
  at: { scale: number; dt: number; others: readonly Rect[] }
): void {
  const shown = glideTo(bubble, box, at.dt);
  fadeOver(
    bubble,
    at.others.some((blob) => rectsOverlap(shown, blob)),
    at.dt
  );
  bubble.body.alpha = bubble.alpha;
  bubble.body.scale.set(at.scale * popScale(bubble));
  bubble.body.position.set(shown.x + shown.w / 2, shown.y + shown.h / 2);
  placeTail(bubble, shown, { below, scale: at.scale });
}

/** Points each bubble at its blob as it stands now; returns every blob's box, screen px. */
function followBlobs(view: MoveHintsView, frame: MoveHintsFrame): Map<number, Rect> {
  const { position, scale } = frame.world;
  const zoom = scale.x;
  const screenX = (x: number): number => position.x + x * zoom;
  const screenY = (y: number): number => position.y + y * zoom;
  const blobs = new Map<number, Rect>();
  for (const player of frame.players) {
    const [w, h] = [player.width * zoom, player.height * zoom];
    blobs.set(player.slot, { x: screenX(player.x) - w / 2, y: screenY(player.y) - h, w, h });
    const bubble = view.bubbles.get(player.slot);
    if (!bubble) continue;
    bubble.anchor = {
      x: screenX(player.x),
      headY: screenY(healthRowTop(player, zoom)) - EDGE / 2,
      feetY: screenY(player.y) + EDGE / 2,
    };
  }
  return blobs;
}

/** Matches the bubbles to this frame's hints. Call once per rendered frame, after the camera. */
export function syncMoveHintsView(view: MoveHintsView, frame: MoveHintsFrame): void {
  const { viewport, topInset, dt } = frame;
  matchHints(view, frame.hints, dt);
  if (view.bubbles.size === 0) return;
  const scale = Math.min(1, viewport.width / DESIGN_WIDTH);
  const blobs = followBlobs(view, frame);
  // Slot order, so the same player keeps the same place in a stack.
  const bubbles = [...view.bubbles].sort(([a], [b]) => a - b);
  const wishes = bubbles.map(
    ([slot, { anchor, size }]): BubbleWish => ({
      slot,
      ...anchor,
      w: size.w * scale,
      h: size.h * scale,
    })
  );
  const places = placeBubbles(wishes, {
    x: EDGE,
    y: topInset,
    w: viewport.width - EDGE * 2,
    h: viewport.height - topInset - EDGE,
    tail: TAIL.length * scale,
    gap: BUBBLE.gap * scale,
  });
  bubbles.forEach(([slot, bubble], i) => {
    const others = [...blobs].flatMap(([other, blob]) => (other === slot ? [] : [blob]));
    placeBubble(bubble, places[i]!, { scale, dt, others });
  });
}
