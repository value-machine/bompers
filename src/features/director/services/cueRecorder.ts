import {
  DEFAULT_SOUND_SETTINGS,
  type AudioEngine,
  type SoundCue,
  type SoundLoop,
} from "@/features/sound/api/soundApi";
import type { RecordedSound } from "@/features/director/types/director.types";

/** An audio engine that plays nothing and writes down what the match asked for, per frame. */
export interface CueRecorder {
  engine: AudioEngine;
  /** Frame index (whole trailer) that the next cues belong to. */
  setFrame(frame: number): void;
  sounds: RecordedSound[];
}

/**
 * The match's sound code runs unchanged on this engine, so the trailer hears exactly the cues the
 * game plays; the mix script lays the real sound files at those frames.
 */
export function createCueRecorder(): CueRecorder {
  const sounds: RecordedSound[] = [];
  let frame = 0;
  const engine: AudioEngine = {
    playCue: (cue: SoundCue) => {
      sounds.push({ frame, soundId: cue.soundId, slot: cue.slot, gain: cue.gain });
    },
    setLoops: (loops: readonly SoundLoop[]) => {
      for (const loop of loops) {
        sounds.push({
          frame,
          soundId: loop.soundId,
          slot: loop.slot,
          gain: loop.gain,
          loopKey: loop.key,
        });
      }
    },
    playMusic: () => undefined,
    setMusicPaused: () => undefined,
    settings: () => DEFAULT_SOUND_SETTINGS,
    updateSettings: () => undefined,
    subscribe: () => () => undefined,
    toggleMute: () => undefined,
    isMuted: () => false,
    needsGesture: () => false,
    subscribeStatus: () => () => undefined,
    dispose: () => undefined,
  };
  return {
    engine,
    setFrame: (next) => {
      frame = next;
    },
    sounds,
  };
}
