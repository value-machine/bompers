import type { GameState } from "@/features/match/api/matchApi";
import type { TrailerShot } from "@/features/director/services/shotRunner";
import {
  armBlob,
  blendCamera,
  during,
  endSpawnGuard,
  placeBlob,
  ramp,
} from "@/features/director/services/shotKit";

/**
 * Crystal Gap, middle island: red's torch against blue's freeze ray. Two close-ups (the
 * stand-off), then the clash itself on the music lift, with yellow hopping into the steam wall.
 */

const RED = { x: 1100, y: 736 };
const BLUE = { x: 1300, y: 736 };
const YELLOW = { x: 1345, y: 736 };

function stageDuel(state: GameState): void {
  placeBlob(state, { slot: 0, ...RED, facing: 1 });
  placeBlob(state, { slot: 1, ...BLUE, facing: -1 });
  armBlob(state, 0, "torch");
  armBlob(state, 1, "freeze-ray");
  endSpawnGuard(state);
}

/** Stand-off close-up on red: tight, low and tilted, red on the right third looking across. */
export const FACE_RED_SHOT: TrailerShot = {
  id: "face-red",
  levelFile: "crystal-gap.html",
  frames: 52,
  preRoll: 20,
  slots: [0, 1],
  stage: stageDuel,
  inputs: ({ t }) => ({
    0: { aimX: 1, aimY: -0.1, crouch: during(t, 0.3, 0.55) },
    1: { aimX: -1 },
  }),
  camera: ({ t }) => ({ x: RED.x - 55 - t * 12, y: RED.y - 25, zoom: 6.4 + t * 0.5, roll: -0.09 }),
};

/** Stand-off close-up on blue: from the other side, higher and wider, blue on the left. */
export const FACE_BLUE_SHOT: TrailerShot = {
  id: "face-blue",
  levelFile: "crystal-gap.html",
  frames: 61,
  preRoll: 20,
  slots: [0, 1],
  stage: stageDuel,
  inputs: ({ t }) => ({
    0: { aimX: 1 },
    1: { aimX: -1, aimY: during(t, 0.4, 0.7) ? 0.3 : 0, jump: during(t, 0.55, 0.62) },
  }),
  camera: ({ t }) => ({ x: BLUE.x + 75, y: BLUE.y - 55 + t * 10, zoom: 5.0 - t * 0.4, roll: 0.07 }),
};

/** The clash: both fire head-on; the steam wall off-centre, yellow hops in from the right. */
export const CLASH_SHOT: TrailerShot = {
  id: "clash",
  levelFile: "crystal-gap.html",
  frames: 225,
  preRoll: 20,
  slots: [0, 1, 2],
  stage: (state) => {
    stageDuel(state);
    placeBlob(state, { slot: 2, ...YELLOW, facing: -1 });
  },
  inputs: ({ t }) => ({
    // Leaning into the recoil just enough to hold their ground.
    0: { aimX: 1, fire: t > 0, moveX: t > 0 ? 0.5 : 0 },
    1: { aimX: -1, fire: t > 0, moveX: t > 0 ? -0.5 : 0 },
    2: { aimX: -1, jump: during(t, 1.3, 1.38), moveX: during(t, 1.25, 1.7) ? -1 : 0 },
  }),
  camera: ({ t }) =>
    blendCamera(
      { x: 1250, y: 690, zoom: 3.3, roll: 0.06 },
      { x: 1235, y: 705, zoom: 4.3, roll: -0.03 },
      ramp(t, 0, 3.6)
    ),
};
