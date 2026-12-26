import { Container, Graphics } from "pixi.js";
import type { Vec2 } from "@/shared/types/gameGeometry.types";
import { bodyTurn } from "@/shared/utils/localDown";
import { inkColor } from "@/shared/utils/debugInk";
import { contactShadow, CONTACT_SHADOW_RANGE } from "@/shared/utils/contactShadow";
import { syncDisplayById } from "@/shared/utils/displaySync";

/**
 * A render layer of contact shadows (DESIGN_LANGUAGE § 4) under airborne props: one ink ellipse
 * per caster on the first surface below, sized by `contactShadow`. Used by combat (rockets) and
 * collectibles (falling weapon crates). The caller supplies the ground lookup (arena terrain).
 */
export interface ShadowCaster {
  key: string;
  /** Lowest point of the object, toward its own down. */
  x: number;
  y: number;
  width: number;
  /** Which way it falls. */
  down: Vec2;
}

/** Distance from a point to the first ground along `down`, or null when there is none within `range`. */
export type GapBelow = (from: {
  at: Vec2;
  down: Vec2;
  width: number;
  range: number;
}) => number | null;

/** Width of the strip a shadow looks for ground under, world units. */
const SHADOW_PROBE_WIDTH = 4;

export interface ContactShadowLayer {
  container: Container;
  sprites: Map<string, Container>;
}

export const createContactShadowLayer = (label: string): ContactShadowLayer => ({
  container: new Container({ label }),
  sprites: new Map(),
});

/** Matches the layer to this frame's casters. */
export function syncContactShadows(
  layer: ContactShadowLayer,
  frame: { casters: readonly ShadowCaster[]; gapBelow: GapBelow }
): void {
  syncDisplayById(layer.sprites, layer.container, {
    list: frame.casters,
    key: (caster) => caster.key,
    create: () => new Graphics().ellipse(0, 0, 1, 1).fill(inkColor("other")),
    place: (sprite, caster) => {
      const { down } = caster;
      const at = { x: caster.x, y: caster.y };
      const probe = { at, down, width: SHADOW_PROBE_WIDTH, range: CONTACT_SHADOW_RANGE };
      const gap = frame.gapBelow(probe);
      const shadow = gap === null ? null : contactShadow(gap, caster.width);
      sprite.visible = shadow !== null;
      if (!shadow || gap === null) return;
      sprite.position.set(at.x + down.x * gap, at.y + down.y * gap);
      sprite.rotation = bodyTurn(down);
      sprite.scale.set(shadow.width / 2, shadow.height / 2);
      sprite.alpha = shadow.alpha;
    },
  });
}
