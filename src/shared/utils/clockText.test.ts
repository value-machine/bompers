import { describe, expect, it } from "vitest";
import { clockText, roundClockLook } from "@/shared/utils/clockText";

describe("clockText", () => {
  it("should write minutes and two-digit seconds when given whole seconds", () => {
    expect(clockText(8)).toBe("0:08");
    expect(clockText(75)).toBe("1:15");
    expect(clockText(180)).toBe("3:00");
  });
});

describe("roundClockLook", () => {
  const look = (remaining: number) =>
    roundClockLook(remaining, { finalSeconds: 30, pulseSeconds: 10 });

  it("should turn final at 0:30 and stay final when the round runs out", () => {
    expect(look(30.01)).toMatchObject({ text: "0:31", final: false });
    expect(look(30)).toMatchObject({ text: "0:30", final: true, finalAge: 0 });
    expect(look(11)).toMatchObject({ final: true });
    expect(look(0)).toMatchObject({ text: "0:00", final: true });
  });

  it("should pulse once per second only when 10 seconds or fewer are left", () => {
    expect(look(10.9).pulse).toBe(1);
    expect(look(9.9).pulse).toBeGreaterThan(look(9.1).pulse);
    expect(look(0).pulse).toBe(1);
  });
});
