import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMenuFocus } from "@/shared/hooks/useMenuFocus";
import { getMenuFocusModality } from "@/shared/services/menuFocusModality";
import { prefersReducedMotion } from "@/shared/utils/reducedMotion";
import { REVEAL_SCROLL_MS } from "@/shared/utils/revealScroll";

vi.mock("@/shared/utils/reducedMotion", () => ({ prefersReducedMotion: vi.fn(() => false) }));

// A 500 px tall view over two rows: "near" (at 100 px) shows, "far" (at 1000 px) starts off-screen.
const ROW_TOP: Record<string, number> = { near: 100, far: 1000 };
const ROW_HEIGHT = 60;

/** A scrolling view around a menu with real geometry (jsdom lays nothing out). */
function buildMenu(): { menu: HTMLDivElement; scrollTop: () => number; cleanup: () => void } {
  let scrollTop = 0;
  const view = document.createElement("div");
  view.style.overflowY = "auto";
  Object.defineProperties(view, {
    scrollTop: { get: () => scrollTop, set: (v: number) => (scrollTop = v), configurable: true },
    clientHeight: { value: 500, configurable: true },
    scrollHeight: { value: 2000, configurable: true },
    getBoundingClientRect: { value: () => ({ top: 0, bottom: 500 }), configurable: true },
  });
  const menu = document.createElement("div");
  for (const [row, top] of Object.entries(ROW_TOP)) {
    const element = document.createElement("div");
    element.dataset.row = row;
    element.getBoundingClientRect = () =>
      ({ top: top - scrollTop, bottom: top + ROW_HEIGHT - scrollTop }) as DOMRect;
    menu.append(element);
  }
  view.append(menu);
  document.body.append(view);
  return { menu, scrollTop: () => scrollTop, cleanup: () => view.remove() };
}

/** Moves the menu's cursor mark (`aria-current`) to `row`, as a menu render would. */
function markCursor(menu: HTMLElement, row: string): void {
  menu.querySelectorAll<HTMLElement>("[data-row]").forEach((element) => {
    if (element.dataset.row === row) element.setAttribute("aria-current", "true");
    else element.removeAttribute("aria-current");
  });
}

/** Mounts the hook on the menu with the cursor on "near", then shows the mark as a pad press would. */
function renderMenu() {
  const built = buildMenu();
  markCursor(built.menu, "near");
  const hook = renderHook(({ cursor }) => useMenuFocus<HTMLDivElement>(cursor), {
    initialProps: { cursor: "near" },
  });
  hook.result.current.menuRef.current = built.menu;
  act(() => getMenuFocusModality().noteMenuPress());
  const moveCursorTo = (row: string): void => {
    markCursor(built.menu, row);
    hook.rerender({ cursor: row });
  };
  return { ...built, hook, moveCursorTo };
}

describe("useMenuFocus", () => {
  let cleanup = (): void => undefined;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(prefersReducedMotion).mockReturnValue(false);
    window.dispatchEvent(new Event("pointerdown")); // the mark starts hidden
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("should show the focus mark when a key or pad press arrives", () => {
    const menu = renderMenu();
    cleanup = menu.cleanup;
    expect(menu.hook.result.current.menuFocus).toBe("on");
  });

  it("should not scroll when the cursor row is already in view", () => {
    const menu = renderMenu();
    cleanup = menu.cleanup;
    vi.advanceTimersByTime(REVEAL_SCROLL_MS * 2);
    expect(menu.scrollTop()).toBe(0);
  });

  it("should scroll smoothly until the row shows when the cursor moves off-screen", () => {
    const menu = renderMenu();
    cleanup = menu.cleanup;
    menu.moveCursorTo("far");
    vi.advanceTimersByTime(REVEAL_SCROLL_MS / 3);
    // Mid-way: moving, not there yet (an eased scroll, not a jump).
    expect(menu.scrollTop()).toBeGreaterThan(0);
    expect(menu.scrollTop()).toBeLessThan(660);
    vi.advanceTimersByTime(REVEAL_SCROLL_MS * 2);
    // The row's bottom (1060) ends 100 px (the margin) above the view's bottom (500).
    expect(menu.scrollTop()).toBeCloseTo(660);
  });

  it("should scroll at once when the player prefers reduced motion", () => {
    vi.mocked(prefersReducedMotion).mockReturnValue(true);
    const menu = renderMenu();
    cleanup = menu.cleanup;
    menu.moveCursorTo("far");
    expect(menu.scrollTop()).toBe(660);
  });

  it("should not scroll when the cursor moves after pointer use hid the mark", () => {
    const menu = renderMenu();
    cleanup = menu.cleanup;
    act(() => {
      window.dispatchEvent(new Event("pointerdown"));
    });
    menu.moveCursorTo("far");
    vi.advanceTimersByTime(REVEAL_SCROLL_MS * 2);
    expect(menu.scrollTop()).toBe(0);
  });
});
