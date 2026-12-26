import { Container, Graphics } from "pixi.js";
import { GAME_PALETTE } from "@/shared/config/gamePalette";
import type { GravitySource } from "@/shared/types/localDown.types";
import { outlineWidth } from "@/shared/utils/outlineWidth";
import type { CombatEvent } from "@/features/combat/api/combatApi";

/**
 * Drains in space (planet-gravity D5), a plain placeholder until the owner picks a look: a dark
 * hole with a light rim and rings closing in on it, and a ring in the blob's colour that closes
 * when it swallows one. Render only; what a drain takes is decided by `isInDrain`.
 */
export interface DrainView {
  layer: Container;
  drains: Graphics;
}

export const createDrainView = (): DrainView => {
  const drains = new Graphics({ label: "drains" });
  const layer = new Container({ label: "drain layer" });
  layer.addChild(drains);
  return { layer, drains };
};

export interface DrainFrame {
  sources: readonly GravitySource[];
  events: readonly CombatEvent[];
  timeSeconds: number;
  zoom: number;
  /** The OS reduced-motion setting: the rings stand still. */
  reducedMotion: boolean;
}

const LOOK = {
  /** Rings closing in at any time, from this many hole radii out, one round in `seconds`. */
  rings: 3,
  from: 2.5,
  seconds: 2.4,
  /** The ring in the blob's colour as it goes down (juice window `effect`). */
  swallowSeconds: 0.3,
};

/** Rings closing in from the drain's reach to its rim, fading in on the way. */
function drawRings(g: Graphics, drain: GravitySource, look: { phase: number; width: number }) {
  for (let i = 0; i < LOOK.rings; i += 1) {
    const k = (look.phase + i / LOOK.rings) % 1;
    const r = drain.radius * (LOOK.from + (1 - LOOK.from) * k);
    g.circle(drain.x, drain.y, r).stroke({
      width: look.width,
      color: GAME_PALETTE.drain.rim,
      alpha: 0.7 * k,
    });
  }
}

/** A blob that just went down this drain: its colour closes in on the hole. */
function drawSwallows(g: Graphics, drain: GravitySource, frame: DrainFrame, width: number): void {
  for (const event of frame.events) {
    if (event.type !== "playerEliminated" || event.cause !== "out-of-bounds") continue;
    const k = (frame.timeSeconds - event.timeSeconds) / LOOK.swallowSeconds;
    const near = Math.hypot(event.x - drain.x, event.y - drain.y) < drain.radius * 2;
    if (k < 0 || k >= 1 || !near) continue;
    const color = GAME_PALETTE.players[event.victimSlot % GAME_PALETTE.players.length]!;
    g.circle(drain.x, drain.y, drain.radius * (2 - 1.5 * k)).stroke({ width: width * 3, color });
  }
}

export function syncDrainView(view: DrainView, frame: DrainFrame): void {
  const g = view.drains.clear();
  const { width } = outlineWidth("prop", frame.zoom);
  const phase = frame.reducedMotion ? 0.5 : (frame.timeSeconds / LOOK.seconds) % 1;
  for (const drain of frame.sources) {
    if (!drain.isDrain) continue;
    drawRings(g, drain, { phase, width });
    g.circle(drain.x, drain.y, drain.radius)
      .fill(GAME_PALETTE.drain.hole)
      .stroke({ width: width * 1.5, color: GAME_PALETTE.drain.rim });
    drawSwallows(g, drain, frame, width);
  }
}
