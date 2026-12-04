import { describe, expect, it } from "vitest";
import {
  BACKDROP_THEMES,
  DEFAULT_BACKDROP_THEME_ID,
} from "@/features/backdrop-themes/api/backdropThemesApi";
import { WORLDS, groupByWorld, worldOfTheme } from "@/features/worlds/services/worldRegistry";

describe("worldRegistry", () => {
  it("should have one world per backdrop theme in theme-registry order when built", () => {
    expect(WORLDS.map((world) => world.themeId)).toEqual(Object.keys(BACKDROP_THEMES));
  });

  it("should put a level in the default theme's world when its theme is missing or unknown", () => {
    expect(worldOfTheme(undefined).id).toBe(DEFAULT_BACKDROP_THEME_ID);
    expect(worldOfTheme("no-such-theme").id).toBe(DEFAULT_BACKDROP_THEME_ID);
    expect(worldOfTheme("snowy-peaks").id).toBe("snowy-peaks");
  });

  it("should group items by world in world order and leave out empty worlds when grouping", () => {
    const levels = [
      { id: "a", theme: "snowy-peaks" },
      { id: "b", theme: undefined },
      { id: "c", theme: "snowy-peaks" },
    ];
    const groups = groupByWorld(levels, (level) => level.theme);
    expect(groups.map((group) => group.world.id)).toEqual(["meadow", "snowy-peaks"]);
    expect(groups[1]?.items.map((level) => level.id)).toEqual(["a", "c"]);
  });
});
