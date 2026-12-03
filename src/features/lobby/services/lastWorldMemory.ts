/** Where the lobby keeps the last world across reloads (world-switcher D5). */
export const LAST_WORLD_STORAGE_KEY = "bompers.lobby.world";

/** The world picked last time, or null (none yet, or storage unavailable). */
export function readLastWorld(): string | null {
  try {
    return window.localStorage.getItem(LAST_WORLD_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function writeLastWorld(worldId: string): void {
  try {
    window.localStorage.setItem(LAST_WORLD_STORAGE_KEY, worldId);
  } catch {
    // Storage unavailable (private mode): the world lasts for this page only.
  }
}
