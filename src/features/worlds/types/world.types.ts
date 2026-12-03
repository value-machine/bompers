/**
 * A world: a group of levels the lobby switches between (Bomper Isles). The owner's rule is
 * "themes = worlds" (world-switcher Q2), so each world belongs to one backdrop theme. Worlds are
 * their own entity so they can carry more later (for example their own minigames).
 */
export interface World {
  /** Stable ID; the same as its theme's ID. */
  id: string;
  /** Backdrop theme (`data-theme`) whose levels form this world. */
  themeId: string;
  label: string;
  /** CSS colour for the world's mark in menus (the theme's sky). */
  color: string;
}

/** One world and the items (for example levels) that belong to it. */
export interface WorldGroup<T> {
  world: World;
  items: T[];
}
