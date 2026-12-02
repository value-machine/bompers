import type { TrailerShot } from "@/features/director/services/shotRunner";
import {
  armBlob,
  blendCamera,
  blobAt,
  during,
  endSpawnGuard,
  placeBlob,
  ramp,
} from "@/features/director/services/shotKit";

/**
 * Cold open, Ball Playground: a tight, off-centre close-up on yellow among the beach balls;
 * red rocket-jumps up through the frame and the camera pulls back and tilts after it.
 */
export const OPEN_SHOT: TrailerShot = {
  id: "open",
  levelFile: "ball-playground.html",
  frames: 150,
  preRoll: 40,
  slots: [0, 1, 2, 3],
  stage: (state) => {
    placeBlob(state, { slot: 2, x: 2480, y: 1176, facing: -1 });
    placeBlob(state, { slot: 0, x: 2330, y: 1176, facing: 1 });
    placeBlob(state, { slot: 1, x: 1216, y: 1176 });
    placeBlob(state, { slot: 3, x: 1360, y: 1176 });
    armBlob(state, 0, "rocket-launcher");
    endSpawnGuard(state);
  },
  inputs: ({ t }) => ({
    0: {
      jump: during(t, 0.6, 0.9),
      aimX: t > 1.0 ? -0.5 : 0,
      aimY: t > 0.62 ? 1 : 0,
      fire: during(t, 0.72, 0.76) || during(t, 1.12, 1.16),
      moveX: t > 0.8 ? 0.6 : 0,
    },
    2: {
      aimX: t < 0.75 ? -1 : -0.25,
      aimY: t < 0.75 ? 0 : -1,
      jump: during(t, 0.95, 1.1),
    },
  }),
  camera: ({ state, t }) => {
    const yellow = blobAt(state, 2);
    const red = blobAt(state, 0);
    const close = { x: yellow.x - 70, y: yellow.y - 30, zoom: 5.5, roll: -0.06 };
    // Low and tilted: the ground stays in shot while red rockets up and out of the top.
    const chase = {
      x: (red.x + yellow.x) / 2,
      y: Math.max(red.y + 140, 1010),
      zoom: 2.1,
      roll: 0.09,
    };
    return blendCamera(close, chase, ramp(t, 0.74, 1.25));
  },
};

/** Ball Playground: green boards a kart and ploughs through the ball pile into blue; low tracking camera. */
export const KART_SHOT: TrailerShot = {
  id: "kart",
  levelFile: "ball-playground.html",
  frames: 112,
  preRoll: 30,
  slots: [1, 3],
  stage: (state) => {
    placeBlob(state, { slot: 3, x: 2236, y: 1176 });
    placeBlob(state, { slot: 1, x: 2600, y: 1176, facing: -1 });
    endSpawnGuard(state);
  },
  inputs: ({ t }) => ({
    3: { crouch: during(t, -0.4, -0.3), moveX: t > -0.2 ? 1 : 0, jump: during(t, 1.2, 1.35) },
    1: { aimX: -1, moveX: during(t, 0.3, 0.6) ? -0.5 : 0 },
  }),
  camera: ({ state, t }) => {
    const green = blobAt(state, 3);
    return { x: green.x + 110, y: 1130 - t * 25, zoom: 4.3 - t * 0.5, roll: 0.035 };
  },
};

/** When the homing shot punches in on red, just before the hit (s). */
const HOMING_PUNCH_AT = 1.1;

/** Floating Garden: blue fires a homing missile off its plateau; a wide tilted frame, then a punch-in on red. */
export const HOMING_SHOT: TrailerShot = {
  id: "homing",
  levelFile: "floating-garden.html",
  frames: 113,
  preRoll: 20,
  slots: [0, 1],
  stage: (state) => {
    placeBlob(state, { slot: 1, x: 1110, y: 436, facing: -1 });
    placeBlob(state, { slot: 0, x: 620, y: 616, facing: 1 });
    armBlob(state, 1, "homing-launcher");
    endSpawnGuard(state);
  },
  inputs: ({ t }) => ({
    1: { aimX: -1, aimY: -0.35, fire: during(t, 0.1, 0.15) },
    0: { aimX: 1, aimY: -0.6, crouch: during(t, 0.5, 0.7) },
  }),
  camera: ({ state, t }) => {
    const wide = { x: 860, y: 520, zoom: 2.3, roll: -0.07 };
    const red = blobAt(state, 0);
    const punch = { x: red.x + 70, y: red.y - 50, zoom: 4.6, roll: 0.05 };
    return t < HOMING_PUNCH_AT
      ? blendCamera(wide, { ...wide, x: 800, zoom: 2.6 }, ramp(t, 0, HOMING_PUNCH_AT))
      : punch;
  },
};

/** Bonfire Bridge: yellow torches the cardboard bridge and red on it; low, tilted, pushing in. */
export const TORCH_SHOT: TrailerShot = {
  id: "torch",
  levelFile: "bonfire-bridge.html",
  frames: 90,
  preRoll: 20,
  slots: [0, 2],
  stage: (state) => {
    placeBlob(state, { slot: 2, x: 440, y: 536, facing: 1 });
    placeBlob(state, { slot: 0, x: 590, y: 536, facing: -1 });
    armBlob(state, 2, "torch");
    endSpawnGuard(state);
  },
  inputs: ({ t }) => ({
    2: { aimX: 1, aimY: 0.2, fire: t > 0.1, moveX: t > 0.1 ? 0.8 : 0 },
    0: { moveX: during(t, 0.05, 0.4) ? -1 : 0, aimX: -1 },
  }),
  camera: ({ t }) =>
    blendCamera(
      { x: 545, y: 505, zoom: 3.8, roll: 0.1 },
      { x: 570, y: 515, zoom: 4.6, roll: 0.05 },
      ramp(t, 0, 1.5)
    ),
};

/** Slush Bowl: blue's freeze-ray mist turns green into a block, red dashes in and shatters it. */
export const FREEZE_SHOT: TrailerShot = {
  id: "freeze",
  levelFile: "slush-bowl.html",
  frames: 97,
  preRoll: 20,
  slots: [0, 1, 3],
  stage: (state) => {
    placeBlob(state, { slot: 1, x: 770, y: 756, facing: 1 });
    placeBlob(state, { slot: 3, x: 870, y: 756, facing: -1 });
    placeBlob(state, { slot: 0, x: 1020, y: 756, facing: -1 });
    armBlob(state, 1, "freeze-ray");
    endSpawnGuard(state);
  },
  inputs: ({ t }) => ({
    1: { aimX: 1, fire: during(t, 0, 0.85) },
    3: { moveX: during(t, 0, 0.2) ? -1 : 0, aimX: -1 },
    0: { aimX: -1, fire: during(t, 0.95, 1.2) },
  }),
  camera: ({ state, t }) => {
    const green = blobAt(state, 3);
    return { x: green.x - 20 + t * 30, y: green.y - 50, zoom: 4.6 - t * 0.4, roll: -0.08 };
  },
};
