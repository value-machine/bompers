import { useEffect, useRef, type RefObject } from "react";
import { useMenuFocusVisible } from "@/shared/hooks/useMenuFocusVisible";
import { revealInScrollParent } from "@/shared/utils/revealScroll";

/** The cursor row of a controller-navigable menu marks itself with `aria-current`. */
export const MENU_CURSOR_SELECTOR = '[aria-current="true"]';

export interface MenuFocus<T extends HTMLElement> {
  /** Goes on the menu root (the element that carries `group/menu`). */
  menuRef: RefObject<T | null>;
  /** For `data-menu-focus` on the menu root: the focus mark shows only on "on". */
  menuFocus: "on" | "off";
}

/**
 * The focus mechanism every controller-navigable menu shares: whether the mark shows (key / pad
 * input, controller-focus D2) and keeping the cursor row in view. When the cursor moves while
 * the mark shows, the page scrolls just enough to show the row with room around it, eased
 * (instant under reduced motion). `cursorKey` names the cursor's row; a change triggers the reveal.
 */
export function useMenuFocus<T extends HTMLElement>(cursorKey: string): MenuFocus<T> {
  const menuRef = useRef<T>(null);
  const visible = useMenuFocusVisible();

  useEffect(() => {
    if (!visible) return;
    const cursor = menuRef.current?.querySelector<HTMLElement>(MENU_CURSOR_SELECTOR);
    return cursor ? revealInScrollParent(cursor) : undefined;
  }, [cursorKey, visible]);

  return { menuRef, menuFocus: visible ? "on" : "off" };
}
