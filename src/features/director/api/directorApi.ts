/** Public seam of the director feature: the dev-only trailer capture page (`?director=trailer`). */
import { startDirectorSession } from "@/features/director/services/directorSession";
import { TRAILER_CUT } from "@/features/director/services/trailerCut";

/** Starts the trailer director in `host`; the capture script drives it through `window.__director`. */
export const startDirector = (host: HTMLElement): Promise<void> =>
  startDirectorSession(host, TRAILER_CUT);
