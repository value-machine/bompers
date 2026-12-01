import { describe, expect, it } from "vitest";
import { revealMargin, revealScrollDelta } from "@/shared/utils/revealScroll";

const VIEW = { top: 0, bottom: 500 };
const MARGIN = 100;

describe("revealScrollDelta", () => {
  it("should not scroll when the item sits inside the view with room around it", () => {
    expect(revealScrollDelta({ top: 200, bottom: 260 }, VIEW, MARGIN)).toBe(0);
  });

  it("should scroll down just far enough to leave the margin when the item is below the view", () => {
    expect(revealScrollDelta({ top: 600, bottom: 660 }, VIEW, MARGIN)).toBe(260);
  });

  it("should scroll up just far enough to leave the margin when the item is above the view", () => {
    expect(revealScrollDelta({ top: -80, bottom: -20 }, VIEW, MARGIN)).toBe(-180);
  });

  it("should centre the item when it fits the view but not with the full margin", () => {
    expect(revealScrollDelta({ top: 700, bottom: 1100 }, VIEW, MARGIN)).toBe(650);
  });

  it("should align the item's top when the item is taller than the view", () => {
    expect(revealScrollDelta({ top: 300, bottom: 1000 }, VIEW, MARGIN)).toBe(300);
  });
});

describe("revealMargin", () => {
  it("should keep the margin between 24 and 120 px when the view is tiny or huge", () => {
    expect(revealMargin(50)).toBe(24);
    expect(revealMargin(500)).toBe(100);
    expect(revealMargin(2000)).toBe(120);
  });
});
