/**
 * Calls `onChange` with whether the page is hidden (another tab, a minimised window, a locked
 * phone): once now and on every change. Returns the stop.
 */
export function watchPageHidden(onChange: (hidden: boolean) => void): () => void {
  const report = (): void => onChange(document.hidden);
  report();
  document.addEventListener("visibilitychange", report);
  return () => document.removeEventListener("visibilitychange", report);
}
