import { describe, expect, it } from "vitest";
import { clockText } from "@/shared/utils/clockText";

describe("clockText", () => {
  it("should write minutes and two-digit seconds when given whole seconds", () => {
    expect(clockText(8)).toBe("0:08");
    expect(clockText(75)).toBe("1:15");
    expect(clockText(180)).toBe("3:00");
  });
});
