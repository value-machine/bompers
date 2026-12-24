/** Whole seconds as `m:ss`. The caller rounds: a countdown up, a time achieved down. */
export const clockText = (wholeSeconds: number): string =>
  `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, "0")}`;

export interface RoundClockLook {
  text: string;
  /** In the final phase: the clock is bigger and orange until the round is over. */
  final: boolean;
  /** Seconds since the final phase began (negative before it). */
  finalAge: number;
  /** Scale of the numerals: one pulse per second near the end, largest as the second ticks over. */
  pulse: number;
}

/** How a round's countdown shows with `remainingSeconds` left (0 once the round has ended). */
export function roundClockLook(
  remainingSeconds: number,
  from: { finalSeconds: number; pulseSeconds: number }
): RoundClockLook {
  const pulsing = remainingSeconds > 0 && remainingSeconds <= from.pulseSeconds;
  return {
    text: clockText(Math.ceil(remainingSeconds)),
    final: remainingSeconds <= from.finalSeconds,
    finalAge: from.finalSeconds - remainingSeconds,
    pulse: pulsing ? 1 + 0.12 * (remainingSeconds % 1) : 1,
  };
}
