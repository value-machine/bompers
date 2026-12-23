/** Number work of the frame-cost benchmark (`perf-bench.mjs`), apart so it can be tested. */

/** The value at share `p` (0–1) of the sorted list, nearest rank; 0 for an empty list. */
export function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)];
}

/** Median, 95th percentile and worst of a list. */
export const summarize = (values) => ({
  median: percentile(values, 0.5),
  p95: percentile(values, 0.95),
  worst: percentile(values, 1),
});

/** A frame's whole cost: the sum of its parts. */
export const frameTotal = (frame) => Object.values(frame.ms).reduce((sum, ms) => sum + ms, 0);

/**
 * One frame list from several runs of the same scene. The runs do the same work frame by frame, so
 * of each frame the cheapest run's is kept, whole. That drops most of the machine's noise, and with
 * it most garbage-collection pauses, which land on other frames in every run.
 * Throws when the runs' counts differ: then they did not do the same work.
 */
export function mergeRuns(runs) {
  const [first, ...others] = runs;
  return first.map((frame, i) =>
    others.reduce((best, run) => {
      if (JSON.stringify(run[i].counts) !== JSON.stringify(frame.counts)) {
        throw new Error(`frame ${i}: two runs of one scene counted different work`);
      }
      return frameTotal(run[i]) < frameTotal(best) ? run[i] : best;
    }, frame)
  );
}
