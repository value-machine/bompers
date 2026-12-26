import { beforeEach, describe, expect, it, vi } from "vitest";
import { Cache, Container, Texture, TextureSource, type Renderer } from "pixi.js";
import {
  createBackdropView,
  destroyBackdropView,
  rebakeBackdropView,
  syncBackdropView,
} from "@/features/backdrop/services/backdropRenderer";
import { resolveBackdropTheme } from "@/features/backdrop-themes/api/backdropThemesApi";

const FRAME = {
  viewport: { width: 800, height: 600 },
  camera: { centerX: 500, centerY: 300, zoom: 1 },
  worldHeight: 600,
  nowMs: 0,
};

/** Hands out bare textures and remembers their sources (jsdom has no WebGL to bake with). */
function bakingRenderer() {
  const sources: TextureSource[] = [];
  const renderer = {
    generateTexture: () => {
      const source = new TextureSource({ width: 64, height: 64 });
      sources.push(source);
      return new Texture({ source });
    },
  } as unknown as Renderer;
  return { renderer, live: () => sources.filter((source) => !source.destroyed).length };
}

describe("backdrop textures", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });

  it("should leave no texture behind when a round's backdrop is destroyed", () => {
    for (const id of ["meadow", "snowy-peaks", "lava-cave", "night-sky", "open-space"]) {
      const { renderer, live } = bakingRenderer();
      const view = createBackdropView(renderer, resolveBackdropTheme(id));
      const sky = view.sky.texture.source;
      expect(live()).toBeGreaterThan(0);
      expect(Cache.has(sky.resource)).toBe(false);
      destroyBackdropView(view);
      expect(live()).toBe(0);
      expect(sky.destroyed).toBe(true);
      expect(Texture.WHITE.source).not.toBeNull();
    }
  });

  it("should take the old backdrop's place and position when it is baked again", () => {
    const { renderer, live } = bakingRenderer();
    const stage = new Container();
    const view = createBackdropView(renderer, resolveBackdropTheme("meadow"));
    stage.addChild(view.root, new Container());
    syncBackdropView(view, FRAME);
    const before = live();
    const placed = { x: view.far!.top.x, y: view.far!.top.y, width: view.far!.top.width };

    const fresh = rebakeBackdropView(renderer, view);

    expect(stage.children[0]).toBe(fresh.root);
    expect(stage.children).toHaveLength(2);
    expect(live()).toBe(before);
    expect({ x: fresh.far!.top.x, y: fresh.far!.top.y, width: fresh.far!.top.width }).toEqual(
      placed
    );
  });

  it("should fill the whole screen with sky when a theme has no ground", () => {
    const { renderer } = bakingRenderer();
    const view = createBackdropView(renderer, resolveBackdropTheme("open-space"));
    syncBackdropView(view, FRAME);
    expect(view.near).toBeNull();
    expect(view.sky.height).toBe(FRAME.viewport.height);
  });
});
