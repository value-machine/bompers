import { Container, Graphics } from "pixi.js";
import { terrainSwatch } from "@/shared/config/gamePalette";
import type { DressingPiece, LevelDressing } from "@/shared/types/dressing.types";
import type { Vec2 } from "@/shared/types/gameGeometry.types";
import { isSolidAt, type TerrainGrid } from "@/features/arena/api/arenaApi";
import {
  createFaceLids,
  drawFace,
  type FaceLids,
  type FaceSight,
} from "@/features/ground-dressing/services/groundFace";

/**
 * Draws what lies on a level's ground: the small pieces, drawn again only when a crater took some
 * of them, and the faces, drawn every frame because they look around. Render only.
 */
export interface DressingView {
  layer: Container;
  /** The pieces in patches of the level, so a crater redraws only the ones it reached. */
  patches: DressingPatch[];
  faces: Graphics;
  lids: FaceLids[];
  /** The terrain's `shapeVersion` the pieces were last looked at. */
  version: number;
}

interface DressingPatch {
  g: Graphics;
  pieces: readonly DressingPiece[];
}

/** Patches this wide and high, world units. */
const PATCH = 256;

function patchesOf(pieces: readonly DressingPiece[]): DressingPatch[] {
  const byPlace = new Map<string, DressingPiece[]>();
  for (const piece of pieces) {
    const { x, y } = piece.anchors[0]!;
    const key = `${Math.floor(x / PATCH)}:${Math.floor(y / PATCH)}`;
    const patch = byPlace.get(key);
    if (patch) patch.push(piece);
    else byPlace.set(key, [piece]);
  }
  return [...byPlace.values()].map((list) => ({
    g: new Graphics({ label: "dressing" }),
    pieces: list,
  }));
}

function drawPatch({ g, pieces }: DressingPatch): void {
  g.clear();
  for (const { shape, colorId, tone } of pieces) {
    if (shape.type === "circle") g.circle(shape.cx, shape.cy, shape.r);
    else g.poly(shape.points.flatMap(({ x, y }) => [x, y]));
    g.fill(terrainSwatch(colorId)[tone]);
  }
}

export function createDressingView(dressing: LevelDressing | undefined): DressingView {
  const layer = new Container({ label: "ground-dressing" });
  const patches = patchesOf(dressing?.pieces ?? []);
  const faces = new Graphics({ label: "ground-faces" });
  for (const patch of patches) drawPatch(patch);
  layer.addChild(...patches.map(({ g }) => g), faces);
  return { layer, patches, faces, lids: (dressing?.faces ?? []).map(createFaceLids), version: -1 };
}

/** Takes away the pieces whose ground is gone. */
function dropLost(view: DressingView, terrain: TerrainGrid): void {
  const isThere = ({ x, y }: Vec2): boolean => isSolidAt(terrain, x, y);
  for (const patch of view.patches) {
    const left = patch.pieces.filter(({ anchors }) => anchors.every(isThere));
    if (left.length === patch.pieces.length) continue;
    patch.pieces = left;
    drawPatch(patch);
  }
}

export interface DressingFrame extends FaceSight {
  dressing: LevelDressing | undefined;
  terrain: TerrainGrid;
}

export function syncDressingView(view: DressingView, frame: DressingFrame): void {
  const { dressing, terrain } = frame;
  if (!dressing) return;
  if (view.version !== terrain.shapeVersion) {
    view.version = terrain.shapeVersion;
    dropLost(view, terrain);
  }
  if (dressing.faces.length === 0) return;
  const g = view.faces.clear();
  dressing.faces.forEach((face, i) => {
    if (isSolidAt(terrain, face.x, face.y))
      drawFace(g, face, { sight: frame, lids: view.lids[i]! });
  });
}
