#!/usr/bin/env node
/**
 * Trailer audio mix: lays the game's own sound files at the frames the director recorded
 * (sounds.json from render-trailer.mjs), at each player's pitch and the cue's gain, and holds the
 * loops (torch, freeze ray, karts) for as long as the game held them; then puts the music under it,
 * ducked briefly by explosions like the game does. Writes a 48 kHz stereo WAV.
 *
 * Usage: node scripts/mix-trailer-audio.mjs --sounds <sounds.json[,more.json]> --music <mp3> --out <wav>
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const RATE = 48000;
const FPS = 60;
const SFX_GAIN = 0.6;
const MUSIC_GAIN = 0.75;
const DUCK = { gain: 10 ** (-4 / 20), seconds: 0.3 };
const LOOP_FADE_SECONDS = 0.04;

function readArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 2) args[argv[i].replace(/^--/, "")] = argv[i + 1];
  for (const key of ["sounds", "music", "out"]) if (!args[key]) throw new Error(`--${key} is required`);
  return args;
}

/** Decodes any audio file to interleaved stereo float samples at RATE. */
function decode(file) {
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-f", "f32le", "-ac", "2", "-ar", String(RATE), "-"], {
    maxBuffer: 1 << 30,
  });
  return new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
}

const cache = new Map();
function soundFile(bank, soundId, take) {
  const urls = bank.files[soundId];
  if (!urls || urls.length === 0) return null;
  const url = urls[take % urls.length];
  if (!cache.has(url)) cache.set(url, decode(join("public", url)));
  return cache.get(url);
}

const rateFor = (bank, slot) => (slot === null ? 1 : 2 ** ((bank.pitch[slot] ?? 0) / 12));

/** Adds `source` (stereo) at `rate` into `mix` from sample frame `at`; `gainAt(i)` per output frame. */
function addVoice(mix, source, { at, rate, gainAt, length }) {
  const sourceFrames = source.length / 2;
  const frames = length ?? Math.floor(sourceFrames / rate);
  for (let i = 0; i < frames; i += 1) {
    const out = at + i;
    if (out < 0 || out * 2 + 1 >= mix.length) continue;
    const pos = (i * rate) % sourceFrames;
    const i0 = Math.floor(pos);
    const i1 = (i0 + 1) % sourceFrames;
    const k = pos - i0;
    const g = gainAt(i);
    mix[out * 2] += (source[i0 * 2] * (1 - k) + source[i1 * 2] * k) * g;
    mix[out * 2 + 1] += (source[i0 * 2 + 1] * (1 - k) + source[i1 * 2 + 1] * k) * g;
  }
}

function mixOneShots(mix, { sounds, bank }, takes) {
  for (const cue of sounds.filter((s) => !s.loopKey)) {
    const take = takes.get(cue.soundId) ?? 0;
    takes.set(cue.soundId, take + 1);
    const source = soundFile(bank, cue.soundId, take);
    if (!source) continue;
    addVoice(mix, source, {
      at: Math.round((cue.frame / FPS) * RATE),
      rate: rateFor(bank, cue.slot),
      gainAt: () => cue.gain * SFX_GAIN,
    });
  }
}

/** Loops: each key's consecutive held frames become one voice with a short fade at each end. */
function mixLoops(mix, { sounds, bank }) {
  const byKey = new Map();
  for (const s of sounds.filter((x) => x.loopKey)) {
    if (!byKey.has(s.loopKey)) byKey.set(s.loopKey, []);
    byKey.get(s.loopKey).push(s);
  }
  const fade = LOOP_FADE_SECONDS * RATE;
  for (const held of byKey.values()) {
    held.sort((a, b) => a.frame - b.frame);
    let run = [held[0]];
    const flush = () => {
      const source = soundFile(bank, run[0].soundId, 0);
      if (!source) return;
      const first = run[0].frame;
      const length = Math.round(((run.at(-1).frame - first + 1) / FPS) * RATE);
      const gains = new Map(run.map((s) => [s.frame, s.gain]));
      addVoice(mix, source, {
        at: Math.round((first / FPS) * RATE),
        rate: rateFor(bank, run[0].slot),
        length,
        gainAt: (i) => {
          const frame = first + Math.floor((i / RATE) * FPS);
          const edge = Math.min(1, i / fade, (length - i) / fade);
          return (gains.get(frame) ?? 0) * SFX_GAIN * edge;
        },
      });
    };
    for (const s of held.slice(1)) {
      if (s.frame === run.at(-1).frame + 1 && s.soundId === run[0].soundId) run.push(s);
      else {
        flush();
        run = [s];
      }
    }
    flush();
  }
}

/** Music gain per output frame: dipped after each explosion, recovering over DUCK.seconds. */
function duckCurve(sounds, frames) {
  const curve = new Float32Array(frames).fill(1);
  const span = DUCK.seconds * RATE;
  for (const s of sounds.filter((x) => x.soundId === "explosion")) {
    const at = Math.round((s.frame / FPS) * RATE);
    for (let i = 0; i < span && at + i < frames; i += 1) {
      const g = DUCK.gain + (1 - DUCK.gain) * (i / span);
      curve[at + i] = Math.min(curve[at + i], g);
    }
  }
  return curve;
}

function writeWav(file, mix) {
  const frames = mix.length / 2;
  const data = Buffer.alloc(frames * 4);
  for (let i = 0; i < mix.length; i += 1) {
    // Soft limit: tanh keeps peaks under full scale without a hard clip.
    data.writeInt16LE(Math.round(Math.tanh(mix[i]) * 32000), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 4, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  writeFileSync(file, Buffer.concat([header, data]));
}

const args = readArgs(process.argv.slice(2));
// Several sounds files (one per capture chunk) merge into one recording: frames are trailer-wide.
const parts = args.sounds.split(",").map((file) => JSON.parse(readFileSync(file, "utf8")));
const recording = { ...parts[0], sounds: parts.flatMap((part) => part.sounds) };
const totalFrames = recording.plan.reduce((sum, entry) => sum + entry.frames, 0);
const frames = Math.round((totalFrames / FPS) * RATE);
const mix = new Float32Array(frames * 2);

mixOneShots(mix, recording, new Map());
mixLoops(mix, recording);

const music = decode(args.music);
const duck = duckCurve(recording.sounds, frames);
for (let i = 0; i < frames && i * 2 + 1 < music.length; i += 1) {
  mix[i * 2] += music[i * 2] * MUSIC_GAIN * duck[i];
  mix[i * 2 + 1] += music[i * 2 + 1] * MUSIC_GAIN * duck[i];
}
writeWav(args.out, mix);
console.log(`mixed ${recording.sounds.length} sound events over ${(frames / RATE).toFixed(2)} s → ${args.out}`);
