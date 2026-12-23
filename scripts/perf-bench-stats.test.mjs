import assert from "node:assert/strict";
import test from "node:test";
import { frameTotal, mergeRuns, summarize } from "./perf-bench-stats.mjs";

test("should give median, 95th percentile and worst when values are unsorted", () => {
  const values = Array.from({ length: 100 }, (_, i) => 100 - i);
  assert.deepEqual(summarize(values), { median: 50, p95: 95, worst: 100 });
});

test("should keep each part's least time when runs did the same work", () => {
  const frame = (step, view) => ({ ms: { step, view }, counts: { redraws: 2 } });
  const merged = mergeRuns([[frame(3, 1)], [frame(2, 4)]]);
  assert.deepEqual(merged, [{ ms: { step: 2, view: 1 }, counts: { redraws: 2 } }]);
  assert.equal(frameTotal(merged[0]), 3);
});

test("should refuse to merge when runs counted different work", () => {
  const frame = (redraws) => ({ ms: { step: 1 }, counts: { redraws } });
  assert.throws(() => mergeRuns([[frame(1)], [frame(2)]]), /different work/);
});
