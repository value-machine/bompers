import type { GameState } from "@/features/match/api/matchApi";
import type { ShotFrame, TrailerShot } from "@/features/director/services/shotRunner";
import type { DirectorCamera } from "@/features/director/types/director.types";
import {
  armBlob,
  blobAt,
  during,
  endSpawnGuard,
  placeBlob,
  setHearts,
} from "@/features/director/services/shotKit";
import { FREEZE_SHOT, HOMING_SHOT, KART_SHOT } from "@/features/director/services/shotsWeapons";

/**
 * The knockout montage: six quick cuts of uneven length, each a victim on its last heart. Three
 * re-time a weapon shot so its hit lands early in the cut; the camera is new for every cut.
 */

interface Retake {
  id: string;
  frames: number;
  /** Seconds of the original shot skipped (simulated in the pre-roll). */
  skip: number;
  victim: number;
  camera: (shot: ShotFrame) => DirectorCamera;
}

/** The same scripted action, started `skip` seconds later, with the victim on one heart. */
function retake(base: TrailerShot, { id, frames, skip, victim, camera }: Retake): TrailerShot {
  const shiftFrames = Math.round(skip * 60);
  return {
    ...base,
    id,
    frames,
    preRoll: (base.preRoll ?? 1) + shiftFrames,
    stage: (state: GameState) => {
      base.stage?.(state);
      setHearts(state, victim, 1);
    },
    inputs: (shot) => base.inputs({ ...shot, t: shot.t + skip, frame: shot.frame + shiftFrames }),
    camera,
  };
}

const KO_HOMING = retake(HOMING_SHOT, {
  id: "ko-homing",
  frames: 54,
  skip: 0.9,
  victim: 0,
  camera: ({ state, t }) => {
    const red = blobAt(state, 0);
    return { x: red.x - 90 - t * 60, y: red.y - 70, zoom: 4.8, roll: -0.11 };
  },
});

const KO_KART = retake(KART_SHOT, {
  id: "ko-kart",
  frames: 50,
  skip: 0.75,
  victim: 1,
  camera: ({ t }) => ({ x: 2700 + t * 60, y: 1080, zoom: 2.3, roll: 0.06 }),
});

const KO_SHATTER = retake(FREEZE_SHOT, {
  id: "ko-shatter",
  frames: 62,
  skip: 0.65,
  victim: 3,
  camera: ({ t }) => ({ x: 860 + t * 50, y: 700, zoom: 3.0 + t * 0.6, roll: 0.03 }),
});

/** Beach Court: blue's rocket point-blank into green; a tight, tilted frame on green. */
const KO_ROCKET: TrailerShot = {
  id: "ko-rocket",
  levelFile: "beach-court.html",
  frames: 55,
  preRoll: 20,
  slots: [1, 3],
  stage: (state) => {
    placeBlob(state, { slot: 1, x: 1000, y: 816, facing: 1 });
    placeBlob(state, { slot: 3, x: 1170, y: 816, facing: -1 });
    armBlob(state, 1, "rocket-launcher");
    setHearts(state, 3, 1);
    endSpawnGuard(state);
  },
  inputs: ({ t }) => ({
    1: { aimX: 1, fire: during(t, 0.12, 0.16) },
    3: { aimX: -1, crouch: during(t, 0.3, 0.6) },
  }),
  camera: ({ t }) => ({ x: 1215 + t * 40, y: 770, zoom: 5.2 - t * 0.8, roll: 0.1 }),
};

/** Start Arena: yellow dashes head-first into red off the edge; a wider, high frame. */
const KO_DASH: TrailerShot = {
  id: "ko-dash",
  levelFile: "start-arena.html",
  frames: 50,
  preRoll: 20,
  slots: [0, 2],
  stage: (state) => {
    placeBlob(state, { slot: 2, x: 1150, y: 936, facing: 1 });
    placeBlob(state, { slot: 0, x: 1290, y: 936, facing: -1 });
    setHearts(state, 0, 1);
    endSpawnGuard(state);
  },
  inputs: ({ t }) => ({
    2: { aimX: 1, fire: during(t, 0.08, 0.3), moveX: t < 0.3 ? 1 : 0 },
    0: { aimX: -1 },
  }),
  camera: ({ t }) => ({ x: 1260 + t * 90, y: 900, zoom: 3.2, roll: -0.08 }),
};

/** Bonfire Bridge: red's rocket off the tower blows yellow off the bridge; a wide, low frame. */
const KO_BRIDGE: TrailerShot = {
  id: "ko-bridge",
  levelFile: "bonfire-bridge.html",
  frames: 66,
  preRoll: 20,
  slots: [0, 2],
  stage: (state) => {
    placeBlob(state, { slot: 0, x: 400, y: 536, facing: 1 });
    placeBlob(state, { slot: 2, x: 600, y: 536, facing: -1 });
    armBlob(state, 0, "rocket-launcher");
    setHearts(state, 2, 1);
    endSpawnGuard(state);
  },
  inputs: ({ t }) => ({
    0: { aimX: 1, aimY: -0.03, fire: during(t, 0.1, 0.14) },
    2: { aimX: -1 },
  }),
  camera: ({ t }) => ({ x: 560 + t * 70, y: 540, zoom: 2.6, roll: -0.06 }),
};

export const KNOCKOUT_SHOTS: readonly TrailerShot[] = [
  KO_ROCKET,
  KO_DASH,
  KO_SHATTER,
  KO_KART,
  KO_HOMING,
  KO_BRIDGE,
];
