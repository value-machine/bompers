import { Matrix, type Graphics } from "pixi.js";
import type { Vec2 } from "@/shared/types/gameGeometry.types";
import { bodyTurn, isUpright } from "@/shared/utils/localDown";

/** Draws upright what belongs to a place whose down is `down`, turned about that place. */
export function drawTurned(g: Graphics, at: { pivot: Vec2; down: Vec2 }, draw: () => void): void {
  const { pivot, down } = at;
  if (isUpright(down)) {
    draw();
    return;
  }
  const turned = new Matrix().translate(-pivot.x, -pivot.y).rotate(bodyTurn(down));
  g.setTransform(turned.translate(pivot.x, pivot.y));
  draw();
  g.resetTransform();
}
