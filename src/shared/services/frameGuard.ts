/** Failed frames (without `CALM_FRAMES` good ones in a row between them) that count as repeated. */
export const REPEATED_ERROR_LIMIT = 30;
/** Good frames in a row after which earlier errors are forgotten. */
export const CALM_FRAMES = 60;
/** Different errors logged per guard, so an error with a changing text cannot flood the console. */
const MAX_LOGGED = 10;

/**
 * Wraps a per-frame callback so an error skips that frame only: Pixi's ticker requests the next
 * animation frame after its listeners return, so one throw would stop the game for good. Each
 * error is logged once; when they keep coming `onRepeatedErrors` runs, and again after as many
 * more.
 */
export function guardFrame<Args extends unknown[]>(
  frame: (...args: Args) => void,
  onRepeatedErrors: () => void
): (...args: Args) => void {
  const logged = new Set<string>();
  let failed = 0;
  let calm = 0;

  const note = (error: unknown): void => {
    const text = String(error);
    if (!logged.has(text) && logged.size < MAX_LOGGED) {
      logged.add(text);
      console.error("Frame skipped after an error:", error);
    }
    calm = 0;
    failed += 1;
    if (failed < REPEATED_ERROR_LIMIT) return;
    failed = 0;
    onRepeatedErrors();
  };

  return (...args) => {
    try {
      frame(...args);
    } catch (error: unknown) {
      note(error);
      return;
    }
    calm += 1;
    if (calm >= CALM_FRAMES) failed = 0;
  };
}
