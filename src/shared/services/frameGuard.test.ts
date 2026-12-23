import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CALM_FRAMES, REPEATED_ERROR_LIMIT, guardFrame } from "@/shared/services/frameGuard";

const repeat = (times: number, run: () => void): void => {
  for (let i = 0; i < times; i += 1) run();
};

function rig() {
  let failing = false;
  const onRepeatedErrors = vi.fn();
  const frame = guardFrame(() => {
    if (failing) throw new Error("boom");
  }, onRepeatedErrors);
  const run = (fail: boolean) => () => {
    failing = fail;
    frame();
  };
  return { good: run(false), bad: run(true), onRepeatedErrors };
}

describe("guardFrame", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it("should log the same error once when it repeats", () => {
    const { bad } = rig();
    repeat(5, bad);
    expect(console.error).toHaveBeenCalledTimes(1);
  });

  it("should report repeated errors when every other frame fails", () => {
    const { good, bad, onRepeatedErrors } = rig();
    repeat(REPEATED_ERROR_LIMIT, () => {
      bad();
      good();
    });
    expect(onRepeatedErrors).toHaveBeenCalledTimes(1);
  });

  it("should forget earlier errors when enough good frames follow", () => {
    const { good, bad, onRepeatedErrors } = rig();
    repeat(REPEATED_ERROR_LIMIT - 1, bad);
    repeat(CALM_FRAMES, good);
    repeat(REPEATED_ERROR_LIMIT - 1, bad);
    expect(onRepeatedErrors).not.toHaveBeenCalled();
  });

  it("should report again when errors go on after the first report", () => {
    const { bad, onRepeatedErrors } = rig();
    repeat(REPEATED_ERROR_LIMIT * 2, bad);
    expect(onRepeatedErrors).toHaveBeenCalledTimes(2);
  });
});
