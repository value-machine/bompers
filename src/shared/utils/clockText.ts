/** Whole seconds as `m:ss`. The caller rounds: a countdown up, a time achieved down. */
export const clockText = (wholeSeconds: number): string =>
  `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, "0")}`;
