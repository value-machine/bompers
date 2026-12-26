/** A falling bomb (bomb-survival-level D5, D11). Position is its centre, world units. */
export interface Bomb {
  id: number;
  x: number;
  y: number;
  /** Fall speed, units / s, toward the down of the place it is at. */
  vy: number;
  /** Sim time it appeared (render: the fuse spark phase). */
  spawnedAt: number;
}

/** Where the waves stand: which wave and whether it is the calm after it. */
export interface BombWave {
  /** 0 before the first wave, then 1, 2, … */
  number: number;
  /** True during the calm after a wave, and before the first wave. */
  calm: boolean;
  /** Sim time the current wave started (null before the first). */
  startedAt: number | null;
}

/** The falling bombs of one round. */
export interface BombsState {
  list: Bomb[];
  nextId: number;
  /** Seconds to the next drop. */
  dropTimer: number;
  /** Generator state for the drop positions (a plain number, `nextRandom`). */
  rngState: number;
  wave: BombWave;
  /** Bombs exploded so far (render / sound read it). */
  detonationCount: number;
}

/** A bomb that went off this step; `kind` is the slot for later bomb kinds (fire, frost, cluster). */
export interface Detonation {
  at: { x: number; y: number };
  kind: "plain";
}
