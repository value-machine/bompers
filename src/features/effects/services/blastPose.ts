import { easeOutBack } from "@/shared/utils/easing";
import { hashNoise } from "@/shared/utils/flyOff";

/**
 * The explosion's shape over time: the "Popcorn cloud" (owner, explosion-visual D1). A white
 * flash, then round fire puffs burst out to the blast radius as one outlined shape, cool into
 * white smoke puffs and drift out as they shrink away. Pure maths in blast-local units; the
 * renderer only moves and scales discs (`blastRenderer.ts`). One design for every blast size:
 * everything scales with `radius`.
 *
 * Timings sit in the juice windows (`gameJuice.ts`): the flash in `flash`, the fire in
 * `effect`, the smoke in `linger`.
 */
export const BLAST_TIMING = {
  /** White flash disc at full size, from the first frame. */
  flashSeconds: 0.05,
  /** The fire is gone (its last lemon heart closes). */
  fireSeconds: 0.2,
  /** The last smoke puff is gone: how long a blast stays drawn. */
  smokeSeconds: 0.46,
} as const;

/** Puffs around the hub. Odd ones are drawn over the players, so a blast wraps around a blob. */
export const BLAST_PUFFS = 7;

/** When the fire puffs turn into smoke. */
const SMOKE_AT = 0.17;

export interface BlastPuff {
  x: number;
  y: number;
  /** Outer disc radius; 0 = not drawn. */
  radius: number;
  /** The lemon heart inside this puff (centre and radius; 0 = not drawn). */
  heart: { x: number; y: number; radius: number };
  /** Drawn over the players (explosion-visual D5). */
  front: boolean;
}

export interface BlastPose {
  /** Radius of the white flash disc; 0 once it is over. */
  flash: number;
  /** Radius of the fire disc that joins the puffs in the middle; 0 once they are smoke. */
  hub: number;
  /** Radius of the white core. */
  core: number;
  /** True once the puffs are smoke (white) instead of fire. */
  smoke: boolean;
  puffs: BlastPuff[];
}

const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
const span = (age: number, from: number, to: number): number => clamp01((age - from) / (to - from));
const easeInQuad = (t: number): number => t * t;
const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;

function puffAt(index: number, age: number, blast: { radius: number; seed: number }): BlastPuff {
  const { radius, seed } = blast;
  const smoke = age > SMOKE_AT;
  const angle = (index / BLAST_PUFFS) * Math.PI * 2 + seed;
  const size = 0.85 + 0.3 * hashNoise(seed, index);
  const delay = 0.06 * hashNoise(seed, index + 9);
  const grow = easeOutBack(span(age, 0.02, 0.11));
  const shrink = 1 - easeInQuad(span(age, 0.14 + delay, smoke ? 0.4 + delay : 0.3));
  const drift = 1 + 0.45 * easeOutCubic(span(age, 0.12, 0.5));
  const reach = radius * 0.5 * grow * drift;
  const dx = Math.cos(angle) * reach;
  const dy = Math.sin(angle) * reach;
  const heart = radius * 0.34 * size * grow * (1 - easeInQuad(span(age, 0.08 + delay, 0.2)));
  return {
    x: dx,
    // Smoke rises a little as it thins out.
    y: dy - radius * 0.25 * span(age, 0.15, 0.5),
    radius: Math.max(0, radius * 0.47 * size * grow * shrink),
    heart: { x: dx * 0.6, y: dy * 0.6, radius: Math.max(0, heart) },
    front: index % 2 === 1,
  };
}

/** The blast `age` seconds after it went off. `seed` (the event's seq) varies the puffs. */
export function blastPose(age: number, blast: { radius: number; seed: number }): BlastPose {
  const { radius } = blast;
  const live = age >= 0 && age < BLAST_TIMING.smokeSeconds;
  const smoke = age > SMOKE_AT;
  const grow = live ? easeOutBack(span(age, 0.02, 0.11)) : 0;
  return {
    flash: age >= 0 && age < BLAST_TIMING.flashSeconds ? radius : 0,
    hub: smoke ? 0 : radius * 0.55 * grow,
    core: Math.max(0, radius * 0.34 * grow * (1 - span(age, 0.06, 0.16))),
    smoke,
    puffs: Array.from({ length: BLAST_PUFFS }, (_, index) =>
      live ? puffAt(index, age, blast) : puffAt(index, BLAST_TIMING.smokeSeconds + 1, blast)
    ),
  };
}
