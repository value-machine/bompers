/**
 * Scrolls the nearest scroll container just enough to show an element with some room around it,
 * eased (instant under reduced motion). Vertical only, so a page never scrolls sideways. Menus use
 * it to keep the controller cursor in view (`useMenuFocus`).
 */
import { prefersReducedMotion } from "@/shared/utils/reducedMotion";

/** A vertical extent in viewport pixels. */
export interface Span {
  top: number;
  bottom: number;
}

/** Room kept between the element and the view's edge: a fifth of the view, 24–120 px. */
export const revealMargin = (viewHeight: number): number =>
  Math.min(120, Math.max(24, viewHeight * 0.2));

/** How long an eased reveal takes (owner: the view moves slowly and smoothly). */
export const REVEAL_SCROLL_MS = 450;

/**
 * Pixels to scroll down (negative: up) so `item` sits inside `view` with `margin` of room. Zero
 * when it already does. When the room doesn't fit, the margin shrinks so the item ends centred;
 * an item taller than the view aligns its top, so its label stays readable.
 */
export function revealScrollDelta(item: Span, view: Span, margin: number): number {
  const itemHeight = item.bottom - item.top;
  const viewHeight = view.bottom - view.top;
  if (itemHeight >= viewHeight) return item.top - view.top;
  const room = Math.min(margin, (viewHeight - itemHeight) / 2);
  if (item.top < view.top + room) return item.top - (view.top + room);
  if (item.bottom > view.bottom - room) return item.bottom - (view.bottom - room);
  return 0;
}

const SCROLLABLE = /auto|scroll|overlay/;

/** The nearest ancestor that scrolls vertically, else the document's scrolling element. */
function scrollParentOf(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (SCROLLABLE.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight)
      return node;
  }
  return document.scrollingElement as HTMLElement | null;
}

function viewOf(container: HTMLElement): Span {
  if (container === document.scrollingElement) return { top: 0, bottom: window.innerHeight };
  const top = container.getBoundingClientRect().top + container.clientTop;
  return { top, bottom: top + container.clientHeight };
}

const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;

/** Tweens `scrollTop` to `target`; stops if someone else scrolls meanwhile. Returns a cancel. */
function animateScrollTop(container: HTMLElement, target: number): () => void {
  const from = container.scrollTop;
  const start = performance.now();
  let last = from;
  let frame = requestAnimationFrame(function step(now) {
    // A wheel or drag took over: leave the view where the player put it.
    if (Math.abs(container.scrollTop - last) > 1) return;
    const t = Math.min(1, (now - start) / REVEAL_SCROLL_MS);
    container.scrollTop = from + (target - from) * easeOutCubic(t);
    last = container.scrollTop;
    if (t < 1) frame = requestAnimationFrame(step);
  });
  return () => cancelAnimationFrame(frame);
}

const NO_OP = (): void => undefined;

/** Brings `element` into view in its scroll container. Returns a cancel for the eased scroll. */
export function revealInScrollParent(element: HTMLElement): () => void {
  const container = scrollParentOf(element);
  if (!container) return NO_OP;
  const view = viewOf(container);
  const rect = element.getBoundingClientRect();
  const delta = revealScrollDelta(rect, view, revealMargin(view.bottom - view.top));
  const max = container.scrollHeight - container.clientHeight;
  const target = Math.min(max, Math.max(0, container.scrollTop + delta));
  if (Math.abs(target - container.scrollTop) < 1) return NO_OP;
  if (prefersReducedMotion()) {
    container.scrollTop = target;
    return NO_OP;
  }
  return animateScrollTop(container, target);
}
