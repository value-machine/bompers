import type { WeaponItemId } from "@/shared/types/weaponItems.types";
import type { TrailerShot } from "@/features/director/services/shotRunner";
import type { BotInput } from "@/features/director/types/director.types";
import {
  armBlob,
  blobAt,
  during,
  endSpawnGuard,
  placeBlob,
} from "@/features/director/services/shotKit";

/**
 * The air-roll motion cut: four blobs, each on its own map with its own weapon, dash-roll
 * through the air firing. Every segment frames its blob at the same screen spot and the camera
 * roll keeps turning across the cuts, so the four read as one continuous flight.
 */

/** Frames per segment; four segments make the 3.75 s (two bars) of the sequence. */
const SEGMENT_FRAMES = [56, 56, 56, 57] as const;
/** The staged blob lands first; the run starts this long into the pre-roll. */
const SETTLE = 0.3;
/** When the recorded part starts, seconds into the run (the jump and the dive come before). */
const RUN_UP = 0.62;
/** Where the blob sits on screen: a little left of centre and above the middle, world units at zoom. */
const SCREEN_OFFSET = { x: 150, y: 35 };
const ZOOM = 3.1;
/** Camera roll across the whole sequence, radians: one long turn through the four cuts. */
const ROLL_FROM = -0.1;
const ROLL_TO = 0.1;

interface AirRollArgs {
  id: string;
  levelFile: string;
  slot: number;
  weapon: WeaponItemId;
  /** Where the run-up starts (spawn height). */
  start: { x: number; y: number };
  /** Index of the segment in the sequence (0–3). */
  index: number;
  /** Dive aim: up-forward by default. */
  dive?: { x: number; y: number };
}

/** Fire for a held spray; taps for launchers (one shot per press). */
const fireFor = (weapon: WeaponItemId, t: number): boolean =>
  weapon === "torch" || weapon === "freeze-ray" ? t > 0 : Math.floor(t * 6) % 2 === 0;

function airRollInputs(args: AirRollArgs, t: number): BotInput {
  // Seconds since the run began: ground jump, release, an air jump with aim = the dive, held on.
  const run = t + RUN_UP;
  const dive = args.dive ?? { x: 1, y: -0.45 };
  const diving = run > 0.34;
  return {
    moveX: run > 0 ? 1 : 0,
    jump: during(run, 0, 0.15) || run > 0.34,
    aimX: diving ? dive.x : 1,
    aimY: diving ? dive.y : 0,
    fire: run > 0.5 && fireFor(args.weapon, t),
  };
}

const startFrame = (index: number): number =>
  SEGMENT_FRAMES.slice(0, index).reduce((sum, frames) => sum + frames, 0);
const TOTAL_FRAMES = SEGMENT_FRAMES.reduce((sum, frames) => sum + frames, 0);

function airRollShot(args: AirRollArgs): TrailerShot {
  const runUpFrames = Math.round((SETTLE + RUN_UP) * 60);
  return {
    id: args.id,
    levelFile: args.levelFile,
    frames: SEGMENT_FRAMES[args.index],
    preRoll: runUpFrames,
    slots: [args.slot],
    stage: (state) => {
      placeBlob(state, { slot: args.slot, x: args.start.x, y: args.start.y });
      armBlob(state, args.slot, args.weapon);
      endSpawnGuard(state);
    },
    inputs: ({ t }) => ({ [args.slot]: airRollInputs(args, t) }),
    camera: ({ state, frame }) => {
      const blob = blobAt(state, args.slot);
      const k = (startFrame(args.index) + Math.max(0, frame)) / TOTAL_FRAMES;
      return {
        x: blob.x + SCREEN_OFFSET.x,
        y: blob.y + SCREEN_OFFSET.y,
        zoom: ZOOM,
        roll: ROLL_FROM + (ROLL_TO - ROLL_FROM) * k,
      };
    },
  };
}

export const AIR_ROLL_SHOTS: readonly TrailerShot[] = [
  airRollShot({
    id: "air-rocket",
    levelFile: "floating-garden.html",
    slot: 0,
    weapon: "rocket-launcher",
    start: { x: 455, y: 436 },
    index: 0,
  }),
  airRollShot({
    id: "air-homing",
    levelFile: "slush-bowl.html",
    slot: 1,
    weapon: "homing-launcher",
    start: { x: 170, y: 456 },
    index: 1,
  }),
  airRollShot({
    id: "air-torch",
    levelFile: "bonfire-bridge.html",
    slot: 2,
    weapon: "torch",
    start: { x: 330, y: 536 },
    index: 2,
  }),
  airRollShot({
    id: "air-freeze",
    levelFile: "beach-court.html",
    slot: 3,
    weapon: "freeze-ray",
    start: { x: 560, y: 816 },
    index: 3,
  }),
];
