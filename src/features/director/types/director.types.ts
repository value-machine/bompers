import type { PlayerInput } from "@/shared/types/gameInput.types";

/** Where the director's camera looks: world point at the frame centre, zoom and a roll (radians). */
export interface DirectorCamera {
  x: number;
  y: number;
  zoom: number;
  /** Camera roll for a tilted (dutch) frame, radians; 0 = level. */
  roll?: number;
}

/** One player slot's scripted input for a frame; omitted fields stay idle. */
export type BotInput = Partial<Omit<PlayerInput, "connected">>;

/** A recorded sound: a one-shot cue or a held loop's level on one frame. */
export interface RecordedSound {
  /** Frame index in the whole trailer. */
  frame: number;
  soundId: string;
  slot: number | null;
  gain: number;
  /** A held loop: `key` names the voice, one entry per frame it is held. */
  loopKey?: string;
}
