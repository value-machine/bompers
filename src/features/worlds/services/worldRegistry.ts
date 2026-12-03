import {
  exportBackdropThemes,
  resolveBackdropTheme,
} from "@/features/backdrop-themes/api/backdropThemesApi";
import type { World, WorldGroup } from "@/features/worlds/types/world.types";

/**
 * Every world, in menu order: one per backdrop theme, in theme-registry order (world-switcher
 * Q2: themes = worlds). A new theme is a new world without another line here.
 */
export const WORLDS: readonly World[] = exportBackdropThemes().map((theme) => ({
  id: theme.id,
  themeId: theme.id,
  label: theme.label,
  color: theme.sky.top,
}));

/**
 * The world of a level's theme. No or an unknown theme falls back like the backdrop does (the
 * default theme), so untagged and imported levels land in the default theme's world.
 */
export function worldOfTheme(themeId: string | undefined): World {
  const { id } = resolveBackdropTheme(themeId);
  const world = WORLDS.find((candidate) => candidate.themeId === id) ?? WORLDS[0];
  if (!world) throw new Error("No worlds: the theme registry is empty.");
  return world;
}

/** Items grouped by world, in world order; worlds without items are left out. Item order is kept. */
export function groupByWorld<T>(
  items: readonly T[],
  themeOf: (item: T) => string | undefined
): WorldGroup<T>[] {
  const byWorld = new Map<string, T[]>();
  for (const item of items) {
    const { id } = worldOfTheme(themeOf(item));
    byWorld.set(id, [...(byWorld.get(id) ?? []), item]);
  }
  return WORLDS.flatMap((world) => {
    const grouped = byWorld.get(world.id);
    return grouped ? [{ world, items: grouped }] : [];
  });
}
