import { Application, Container, FillGradient, Graphics, Text } from "pixi.js";
import {
  PANIC_PUPIL_SCALE,
  createPlayersView,
  syncPlayersView,
  type BlobPoseOverlay,
  type BlobWeapon,
  type PlayersView,
} from "@/features/blob-look/api/blobLookApi";
import { createPlayer, type PlayerState } from "@/features/player/api/playerApi";
import { DEFAULT_GAME_TUNABLES } from "@/shared/config/gameTunables";
import { GAME_PALETTE } from "@/shared/config/gamePalette";
import { GAME_FONT_FAMILY } from "@/shared/utils/gameFont";
import type { WeaponItemId } from "@/shared/types/weaponItems.types";
import type { CueRecorder } from "@/features/director/services/cueRecorder";
import {
  DIRECTOR_FPS,
  applyCameraRoll,
  type DirectorClip,
} from "@/features/director/services/shotRunner";

/**
 * The end scene (owner pick B, "group jump freeze", made a mess and close up): the four blobs,
 * drawn by the game's own blob renderer at different depths, sizes, turns and faces, jump; the
 * frame freezes at the top with a flash, a star burst and confetti behind them, and BOMPERS
 * slams in letter by letter. A second burst lands on the music's final hit.
 */

const W = 1920;
const H = 1080;
/** Frames: crouch, then the jump, then the freeze holds to the end. */
export const CELEBRATION_FRAMES = 338;
const JUMP_AT = 22;
const FREEZE_AT = 64;
/** The music's final hit (28.5 s) inside the scene, which starts at 24.37 s. */
const FINAL_HIT_AT = 248;
const TITLE_AT = FREEZE_AT + 8;

interface BlobPlan {
  slot: number;
  weapon: WeaponItemId;
  /** Feet point at the freeze, screen px, and the blob's scale there (its depth). */
  x: number;
  y: number;
  scale: number;
  rotation: number;
  /** Where its eyes and barrel point. */
  aim: { x: number; y: number };
  face: Pick<BlobPoseOverlay, "pupilScale" | "eyesShut">;
  /** How far below the freeze point it crouches before the jump, px. */
  drop: number;
}

/** Back to front: blue far and high, yellow mid-left, red near the middle, green huge and cut off. */
const BLOBS: readonly BlobPlan[] = [
  {
    slot: 1,
    weapon: "freeze-ray",
    x: 1400,
    y: 560,
    scale: 6.2,
    rotation: 0.38,
    aim: { x: 0.7, y: -0.7 },
    face: { pupilScale: PANIC_PUPIL_SCALE },
    drop: 820,
  },
  {
    slot: 2,
    weapon: "homing-launcher",
    x: 520,
    y: 700,
    scale: 8.8,
    rotation: -0.32,
    aim: { x: -0.5, y: -0.85 },
    face: { pupilScale: 1.45 },
    drop: 900,
  },
  {
    slot: 0,
    weapon: "torch",
    x: 1020,
    y: 930,
    scale: 12.5,
    rotation: 0.14,
    aim: { x: -0.3, y: -0.95 },
    face: { eyesShut: true },
    drop: 900,
  },
  {
    slot: 3,
    weapon: "rocket-launcher",
    x: 1720,
    y: 1290,
    scale: 17,
    rotation: -0.27,
    aim: { x: -0.8, y: -0.6 },
    face: { pupilScale: 1.15 },
    drop: 800,
  },
];

const easeOut = (k: number): number => 1 - (1 - k) ** 3;
const clamp01 = (k: number): number => Math.min(1, Math.max(0, k));

/** A small deterministic random stream (the scene must render the same every time). */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

interface Confetto {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  phase: number;
  size: number;
  color: number;
  /** Frame it is thrown. */
  at: number;
}

function makeConfetti(): Confetto[] {
  const rand = seeded(7);
  const colors = [...GAME_PALETTE.players, GAME_PALETTE.helmet, GAME_PALETTE.explosion.mid];
  const burst = (count: number, at: number, from: { x: number; y: number }): Confetto[] =>
    Array.from({ length: count }, (_, i) => ({
      x: from.x + (rand() - 0.5) * 300,
      y: from.y + (rand() - 0.5) * 200,
      vx: (rand() - 0.5) * 1700,
      vy: -500 - rand() * 1100,
      spin: (rand() - 0.5) * 14,
      phase: rand() * 6.28,
      size: 14 + rand() * 18,
      color: colors[i % colors.length] ?? GAME_PALETTE.helmet,
      at: at + Math.floor(rand() * 8),
    }));
  return [
    ...burst(150, FREEZE_AT, { x: W * 0.5, y: H * 0.55 }),
    ...burst(110, FINAL_HIT_AT, { x: W * 0.42, y: H * 0.35 }),
  ];
}

function drawConfetti(g: Graphics, confetti: readonly Confetto[], frame: number): void {
  g.clear();
  const gravity = 1500;
  for (const c of confetti) {
    const t = (frame - c.at) / DIRECTOR_FPS;
    if (t < 0) continue;
    // Air drag: the burst slows quickly, then the pieces flutter down.
    const drag = 1 - Math.exp(-2.2 * t);
    const x = c.x + (c.vx / 2.2) * drag + Math.sin(t * 5 + c.phase) * 30;
    const y = c.y + (c.vy / 2.2) * drag + 0.5 * gravity * 0.35 * t * t;
    if (y > H + 60) continue;
    const turn = c.phase + c.spin * t;
    const w = c.size;
    const h = c.size * 0.55 * Math.abs(Math.cos(turn * 1.3)) + 3;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const corner = (dx: number, dy: number) => [x + dx * cos - dy * sin, y + dx * sin + dy * cos];
    g.poly([
      ...corner(-w / 2, -h / 2),
      ...corner(w / 2, -h / 2),
      ...corner(w / 2, h / 2),
      ...corner(-w / 2, h / 2),
    ]);
    g.fill(c.color);
  }
}

function drawStarBurst(g: Graphics, frame: number): void {
  g.clear();
  const since = frame - FREEZE_AT;
  if (since < 0) return;
  const rays = 14;
  const pulse = frame >= FINAL_HIT_AT ? 1 + 0.12 * Math.exp(-(frame - FINAL_HIT_AT) / 10) : 1;
  const reach = 1500 * easeOut(clamp01(since / 10)) * pulse;
  const turn = since * 0.004;
  for (let i = 0; i < rays; i += 1) {
    const a = turn + (i / rays) * Math.PI * 2;
    const half = (Math.PI / rays) * 0.55;
    g.poly([
      0,
      0,
      Math.cos(a - half) * reach,
      Math.sin(a - half) * reach,
      Math.cos(a + half) * reach,
      Math.sin(a + half) * reach,
    ]);
    g.fill({
      color: i % 2 === 0 ? GAME_PALETTE.explosion.mid : GAME_PALETTE.explosion.outer,
      alpha: 0.85,
    });
  }
  g.circle(0, 0, 70 * pulse);
  g.fill({ color: GAME_PALETTE.explosion.core, alpha: 0.7 });
}

interface BlobActor {
  plan: BlobPlan;
  root: Container;
  view: PlayersView;
  player: PlayerState;
}

function createActor(plan: BlobPlan): BlobActor {
  const root = new Container();
  const view = createPlayersView();
  root.addChild(view.container);
  const player = createPlayer(plan.slot, { x: 0, y: 0 }, DEFAULT_GAME_TUNABLES);
  return { plan, root, view, player };
}

/** Where the blob is on `frame`: crouched below, rising, then held at its freeze pose. */
function poseActor(actor: BlobActor, frame: number): { vy: number; squash: number } {
  const { plan, root } = actor;
  const rise = easeOut(clamp01((frame - JUMP_AT) / (FREEZE_AT - JUMP_AT)));
  const settled = frame >= FREEZE_AT;
  // After the freeze a slow float keeps the still frame alive.
  const float = settled ? Math.sin((frame - FREEZE_AT) / 26 + plan.slot) * 6 : 0;
  root.position.set(plan.x, plan.y + plan.drop * (1 - rise) + float);
  root.scale.set(plan.scale);
  root.rotation = plan.rotation * rise;
  const crouching = frame < JUMP_AT;
  return { vy: settled ? -200 : crouching ? 0 : -1400 * (1 - rise), squash: crouching ? 0.78 : 1 };
}

function syncActor(actor: BlobActor, frame: number, nowMs: number): void {
  const { plan, player, view } = actor;
  const { vy, squash } = poseActor(actor, frame);
  Object.assign(player, {
    grounded: frame < JUMP_AT,
    vy,
    vx: 0,
    aimX: plan.aim.x,
    aimY: plan.aim.y,
    aimHeld: true,
    facing: plan.aim.x < 0 ? -1 : 1,
  });
  const overlay: BlobPoseOverlay = { rotation: 0, sx: 1 / squash, sy: squash, ...plan.face };
  const weapon: BlobWeapon = { itemId: plan.weapon, ready: 1 };
  syncPlayersView(view, [player], {
    nowMs,
    zoom: plan.scale,
    overlays: new Map([[player.id, overlay]]),
    weapons: new Map([[player.id, weapon]]),
  });
}

function createTitle(): Text[] {
  return [..."BOMPERS"].map(
    (letter, i) =>
      new Text({
        text: letter,
        anchor: 0.5,
        style: {
          fontFamily: GAME_FONT_FAMILY,
          fontWeight: "700",
          fontSize: 250,
          fill: GAME_PALETTE.players[i % 4] ?? GAME_PALETTE.helmet,
          stroke: { color: GAME_PALETTE.ink, width: 30, join: "round" },
        },
      })
  );
}

/** Letter layout: a slightly crooked word, each letter at its own height and turn. */
const LETTER_JITTER = [
  { dy: 10, turn: -0.12 },
  { dy: -18, turn: 0.08 },
  { dy: 6, turn: -0.05 },
  { dy: -10, turn: 0.13 },
  { dy: 16, turn: -0.09 },
  { dy: -6, turn: 0.06 },
  { dy: 12, turn: -0.1 },
];

function poseTitle(letters: readonly Text[], frame: number): void {
  const spacing = 168;
  const left = 905 - (spacing * (letters.length - 1)) / 2;
  letters.forEach((letter, i) => {
    const since = frame - TITLE_AT - i * 2;
    letter.visible = since >= 0;
    const jitter = LETTER_JITTER[i] ?? { dy: 0, turn: 0 };
    // Slams down from large, squashes on landing, springs back; bumps again on the final hit.
    const land = clamp01(since / 6);
    const big = 2.6 - 1.6 * easeOut(land);
    const squash =
      since >= 6 ? 1 - 0.22 * Math.exp(-(since - 6) / 5) * Math.cos((since - 6) / 2) : 1;
    const hit = frame >= FINAL_HIT_AT ? 1 + 0.14 * Math.exp(-(frame - FINAL_HIT_AT - i) / 6) : 1;
    letter.scale.set(big * (2 - squash) * hit, big * squash * hit);
    letter.position.set(left + i * spacing, 245 + jitter.dy);
    letter.rotation = jitter.turn - 0.06;
  });
}

/** The scene's sounds, from the game's own set: four jumps, the freeze burst, the title's round end. */
function recordCelebrationSounds(recorder: CueRecorder, firstFrame: number): void {
  const at = (frame: number, soundId: string, slot: number | null, gain: number) =>
    recorder.sounds.push({ frame: firstFrame + frame, soundId, slot, gain });
  BLOBS.forEach((blob, i) => at(JUMP_AT + i, "jump", blob.slot, 0.9));
  at(FREEZE_AT, "explosion", null, 0.8);
  at(TITLE_AT, "round-end", null, 0.9);
}

/** The scene as a director clip on `app` (fills the stage, tilted, pushing in slowly). */
export function createCelebrationClip(
  app: Application,
  firstFrame: number,
  recorder: CueRecorder
): DirectorClip {
  recordCelebrationSounds(recorder, firstFrame);
  const world = new Container();
  const sky = new Graphics().rect(0, 0, W, H).fill(
    new FillGradient({
      type: "linear",
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      colorStops: [
        { offset: 0, color: GAME_PALETTE.sky.top },
        { offset: 1, color: GAME_PALETTE.sky.bottom },
      ],
    })
  );
  const burst = new Graphics();
  burst.position.set(W * 0.5, H * 0.52);
  const actors = BLOBS.map(createActor);
  const confetti = makeConfetti();
  const confettiLayer = new Graphics();
  const letters = createTitle();
  const flash = new Graphics().rect(0, 0, W, H).fill(0xffffff);
  world.addChild(sky, burst, ...actors.map((a) => a.root), confettiLayer, ...letters);
  app.stage.addChild(world, flash);

  return {
    frames: CELEBRATION_FRAMES,
    drawFrame: (frame) => {
      // The blobs' own animation clock stops at the freeze: the frame holds.
      const clockFrame = Math.min(frame, FREEZE_AT);
      const nowMs = ((firstFrame + clockFrame) * 1000) / DIRECTOR_FPS;
      actors.forEach((actor) => syncActor(actor, frame, nowMs));
      drawStarBurst(burst, frame);
      drawConfetti(confettiLayer, confetti, frame);
      poseTitle(letters, frame);
      const sinceFreeze = frame - FREEZE_AT;
      flash.alpha = sinceFreeze >= 0 ? 0.85 * Math.exp(-sinceFreeze / 4) : 0;
      // A slow push in after the freeze, around the middle of the frame.
      const push = 1 + 0.05 * clamp01(sinceFreeze / (CELEBRATION_FRAMES - FREEZE_AT));
      world.pivot.set(W / 2, H / 2);
      world.position.set(W / 2, H / 2);
      world.scale.set(push);
      applyCameraRoll(app, -0.05 + 0.02 * clamp01(sinceFreeze / 200));
    },
    dispose: () => {
      app.stage.removeChildren().forEach((child) => child.destroy({ children: true }));
      applyCameraRoll(app, 0);
    },
  };
}
