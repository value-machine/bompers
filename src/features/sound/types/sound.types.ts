/**
 * Sound types. The sound feature reads the sim after each frame and turns what changed into
 * cues; it never writes to the sim. Sound IDs are content-catalog IDs (kind "sound").
 */

/** One sound to play now. */
/** A knocked-out blob bursting into goo (the knockout layer's log, read by `n`). */
export interface SoundBurst {
  n: number;
  slot: number;
}

export interface SoundCue {
  /** Content-catalog sound ID (`jump`, `explosion`, a material's sound …). */
  soundId: string;
  /** Player slot whose pitch offset applies, or null for unpitched (round, UI) sounds. */
  slot: number | null;
  /** 0–1 loudness for this cue (landings scale with fall speed). */
  gain: number;
}

/** One player's sound-relevant state for this frame (built by the match from its slices). */
export interface SoundPlayerSnapshot {
  slot: number;
  jumpCount: number;
  wallJumpCount: number;
  landCount: number;
  /** Downward speed at the last landing, units / s. */
  lastLandingSpeed: number;
  /** Roll terrain bounces, dash-roll starts and hit rolls that came to rest (monotonic). */
  rollBounceCount: number;
  moveRollCount: number;
  rollRestCount: number;
  /** Crouch starts (monotonic). */
  crouchCount: number;
  /** False while eliminated and waiting to respawn. */
  inPlay: boolean;
  /** Dive phase, and whether the current recovery is a head-on terrain bonk. */
  divePhase: "idle" | "windup" | "travel" | "recovery";
  diveBonked: boolean;
  /** Catalog sound of the material a head-on bonk hit (`"none"` when unknown or not bonked). */
  diveBonkSoundId: string;
  /** Body speed this frame, units / s (a hit victim's knockback: the hit's intensity). */
  speed: number;
  /** Speed into the terrain this step, fastest axis, units / s (0 when nothing was hit). */
  terrainHitSpeed: number;
  /** Point orbs taken over the match (monotonic; pickup-juice D8). */
  orbCount: number;
  /** Headbutt resets taken over the match (monotonic). */
  diveRefillCount: number;
  /** Health pickups taken over the match (monotonic; health-pickups D5). */
  healCount: number;
  /** Dash presses the dive could not take over the match (monotonic; dash-feel lap). */
  diveDeniedCount: number;
  /** Times caught fire / put out by ice over the match (monotonic; fire-burn D7). */
  catchFireCount: number;
  iceDouseCount: number;
  /** Times frozen in an ice block, cracks made in one, blocks broken (monotonic; ice-frozen-blobs D2). */
  frozenCount: number;
  iceCrackCount: number;
  iceShatterCount: number;
}

/**
 * The world's element state for this frame (fire and ice), built by the match. Counts are
 * monotonic where noted, so the reader can see what changed since the last frame.
 */
export interface SoundWorldSnapshot {
  /** Sim time, seconds (rate limits for the thaw and steam cues). */
  timeSeconds: number;
  /** Slots spraying a torch / a freeze ray this step. */
  torchSlots: readonly number[];
  freezeSlots: readonly number[];
  /** Terrain samples burning now, and blobs on fire now. */
  burningSamples: number;
  burningBlobs: number;
  /** Frozen samples that have thawed by themselves over the match (monotonic). */
  thawedSamples: number;
  /** The terrain's frozen-flag version (changes whenever a sample freezes or thaws). */
  frozenVersion: number;
  /** Held beams ending each other in steam this step (beam-clash D1). */
  beamClashes: number;
  /** Weapon-crate landings over the match (monotonic; pickup-juice D2). */
  crateLandings: number;
  /** Survival waves started so far (0 on a versus round): a new one cues the wave start. */
  bombWave: number;
  /** Bouts of a tied round's one-heart duel so far; 0 without one. */
  duelBouts: number;
  /** Physics-object moments made over the match (monotonic; the next one's `seq`). */
  objectMomentCount: number;
  /** Recent physics-object moments with a sound (bounce, catch, freeze, pop…), by `seq`. */
  objectSounds: readonly { seq: number; soundId: string; gain: number }[];
  /**
   * Driven karts this frame (kart lap K9): one engine each, keyed per kart, pitched by its
   * driver's slot, `speed` 0–1 of the speed at which the drive loop has taken over.
   */
  kartEngines: readonly { key: string; slot: number; speed: number }[];
}

/**
 * A held sound: plays on a loop while the frame lists it, at its gain, and fades out when it is
 * gone (`key` tells loops of the same sound apart, e.g. one torch per player).
 */
export interface SoundLoop {
  key: string;
  soundId: string;
  /** Player slot whose pitch applies, or null for world loops. */
  slot: number | null;
  gain: number;
}

/** The two volume channels: sound effects and music. */
export type SoundChannel = "sfx" | "music";

/**
 * The player's audio settings (remembered by the browser). Volumes are 0–1 in tenths; the
 * enabled flags are on/off switches kept apart from the volume (a pause menu can toggle them
 * without losing the level). The M key is a separate master mute.
 */
export interface SoundSettings {
  sfxVolume: number;
  musicVolume: number;
  sfxEnabled: boolean;
  musicEnabled: boolean;
}

/**
 * Why the player hears nothing, shown on the sound-status chip: `blocked` = the browser keeps the
 * sound off until a key or tap (a gamepad press is not enough); `muted` = the player's M mute
 * (remembered by the browser) is on.
 */
export type SoundStatus = "blocked" | "muted";
