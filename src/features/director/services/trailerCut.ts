import type { CutEntry } from "@/features/director/services/directorSession";
import {
  CELEBRATION_FRAMES,
  createCelebrationClip,
} from "@/features/director/services/celebrationScene";
import { AIR_ROLL_SHOTS } from "@/features/director/services/shotsAirRoll";
import { CLASH_SHOT, FACE_BLUE_SHOT, FACE_RED_SHOT } from "@/features/director/services/shotsClash";
import { KNOCKOUT_SHOTS } from "@/features/director/services/shotsKnockouts";
import {
  FREEZE_SHOT,
  HOMING_SHOT,
  KART_SHOT,
  OPEN_SHOT,
  TORCH_SHOT,
} from "@/features/director/services/shotsWeapons";

const shot = (s: CutEntry & { kind: "shot" }): CutEntry => s;

const SHOTS: readonly CutEntry[] = [
  OPEN_SHOT,
  KART_SHOT,
  HOMING_SHOT,
  TORCH_SHOT,
  FREEZE_SHOT,
  ...AIR_ROLL_SHOTS,
  FACE_RED_SHOT,
  FACE_BLUE_SHOT,
  CLASH_SHOT,
  ...KNOCKOUT_SHOTS,
].map((s) => shot({ kind: "shot", shot: s }));

/** The trailer, in order: the shots, then the end scene (see the feature README for the shot list). */
export const TRAILER_CUT: readonly CutEntry[] = [
  ...SHOTS,
  { kind: "scene", id: "celebration", frames: CELEBRATION_FRAMES, create: createCelebrationClip },
];
