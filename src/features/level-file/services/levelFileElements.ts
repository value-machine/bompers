import {
  CATALOG_DEFAULTS,
  hasCatalogEntry,
  itemUseOf,
  type ContentKind,
  type ItemUse,
} from "@/features/content-catalog/api/contentCatalogApi";
import { placeDressing } from "@/features/ground-dressing/api/groundDressingApi";
import { placeStream } from "@/features/streams/api/streamsApi";
import type { TerrainPiece } from "@/features/level/api/levelApi";
import type { LevelDressing } from "@/shared/types/dressing.types";
import type { Shape2D, Vec2 } from "@/shared/types/gameGeometry.types";
import type { GravitySource } from "@/shared/types/localDown.types";
import type { Stream } from "@/shared/types/stream.types";
import { hashSeed } from "@/shared/utils/seededRandom";
import { addWarning, type LevelIssueLog } from "@/features/level-file/services/levelFileIssues";
import { CATALOG_ID_RE } from "@/features/level-file/services/levelFileRoot";
import type { LevelRole, RoleElement } from "@/features/level-file/types/levelFile.types";

/**
 * Role elements of a level root (LEVEL_FORMAT § 5–6): which elements count (W1 unknown role,
 * W2 wrong element, W3 transform, W7 duplicate id, W10 unknown data-*), and their catalog
 * references (W4 unknown or malformed ID, W11 item of the other point role → role default).
 */
const TERRAIN_TAGS = ["rect", "polygon", "circle"] as const;

const ROLE_RULES: Readonly<
  Record<LevelRole, { tags: readonly string[]; attrs: readonly string[] }>
> = {
  terrain: {
    tags: TERRAIN_TAGS,
    attrs: ["data-material", "data-color", "data-effect", "data-sound", "data-behavior"],
  },
  gravity: { tags: ["circle"], attrs: ["data-pull"] },
  drain: { tags: ["circle"], attrs: ["data-pull"] },
  stream: { tags: ["path"], attrs: ["data-speed", "data-color"] },
  object: { tags: ["rect"], attrs: ["data-kind", "data-variant", "data-seed"] },
  dressing: {
    tags: ["circle", "rect"],
    attrs: ["data-kind", "data-color", "data-arc", "data-mood", "data-seed"],
  },
  spawn: { tags: ["circle"], attrs: ["data-behavior"] },
  drop: { tags: ["circle"], attrs: ["data-behavior"] },
  collectible: { tags: ["circle"], attrs: ["data-item", "data-behavior"] },
  bounds: { tags: ["rect"], attrs: [] },
};

const COMMON_ATTRS = ["data-role", "data-label"];

const isLevelRole = (role: string): role is LevelRole =>
  Object.prototype.hasOwnProperty.call(ROLE_RULES, role);

function nameOf(el: Element, role: string, ordinal: number): string {
  const ref = el.getAttribute("id") || el.getAttribute("data-label");
  return ref ? `${role} "${ref}"` : `${role} #${ordinal}`;
}

function hasTransform(el: Element | null, root: Element): boolean {
  for (let node: Element | null = el; node && node !== root; node = node.parentElement) {
    if (node.hasAttribute("transform")) return true;
  }
  return false;
}

const NUMBER = "[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][-+]?\\d+)?";
const ROTATE_RE = new RegExp(
  `^\\s*rotate\\(\\s*(${NUMBER})(?:(?:\\s*,\\s*|\\s+)(${NUMBER})(?:\\s*,\\s*|\\s+)(${NUMBER}))?\\s*\\)\\s*$`
);

/** A turn an object may carry (level-orbit D1): SVG `rotate(a)` about the origin or `rotate(a cx cy)`. */
export interface ObjectTurn {
  degrees: number;
  about: { x: number; y: number };
}

/**
 * An object rect's own `transform`: undefined when it has none, the turn when it is a single
 * SVG `rotate(…)`, null for any other transform (W3). SVG semantics, so the preview matches.
 */
export function readObjectTurn(el: Element): ObjectTurn | null | undefined {
  const raw = el.getAttribute("transform");
  if (raw === null) return undefined;
  const m = ROTATE_RE.exec(raw);
  if (!m) return null;
  return { degrees: Number(m[1]), about: { x: Number(m[2] ?? 0), y: Number(m[3] ?? 0) } };
}

/** `{ rotation }` when the element carries a valid object turn, else nothing (for spreading). */
function turnField(el: Element): { rotation?: ObjectTurn } {
  const rotation = readObjectTurn(el);
  return rotation ? { rotation } : {};
}

/** W3 unless the only transform is an object's own `rotate(…)` (level-orbit D1). */
function transformNotAllowed(item: RoleElement, root: Element): boolean {
  if (item.role !== "object") return hasTransform(item.el, root);
  return hasTransform(item.el.parentElement, root) || readObjectTurn(item.el) === null;
}

/** W2 / W3: false when the element is skipped. */
function passesStructure(item: RoleElement, root: Element, log: LevelIssueLog): boolean {
  const { tags } = ROLE_RULES[item.role];
  const tag = item.el.localName;
  if (!tags.includes(tag)) {
    const allowed = tags.map((t) => `<${t}>`).join(", ");
    addWarning(log, "W2", `${item.name} is a <${tag}>; ${item.role} must be ${allowed}. Ignored.`);
    return false;
  }
  if (transformNotAllowed(item, root)) {
    const objectNote =
      item.role === "object" ? " (an object may only carry its own rotate(a cx cy))" : "";
    addWarning(
      log,
      "W3",
      `${item.name} has a transform (on itself or a parent group); transforms are not allowed${objectNote}. Ignored.`
    );
    return false;
  }
  return true;
}

function warnUnknownAttrs(item: RoleElement, log: LevelIssueLog): void {
  const known = [...COMMON_ATTRS, ...ROLE_RULES[item.role].attrs];
  for (const { name } of Array.from(item.el.attributes)) {
    if (name.startsWith("data-") && !known.includes(name)) {
      addWarning(log, "W10", `${item.name}: ${name} is not used on ${item.role}; ignored.`);
    }
  }
}

interface CollectContext {
  root: Element;
  log: LevelIssueLog;
  ordinals: Map<string, number>;
  seenIds: Set<string>;
}

/** W7: a repeated id is dropped; the element is then named by its ordinal. */
function claimId(item: RoleElement, ordinal: number, ctx: CollectContext): void {
  const id = item.el.getAttribute("id");
  if (!id) return;
  if (!ctx.seenIds.has(id)) {
    ctx.seenIds.add(id);
    return;
  }
  item.name = `${item.role} #${ordinal}`;
  addWarning(
    ctx.log,
    "W7",
    `Duplicate id "${id}" on ${item.name}; the later element loses its id.`
  );
}

function readRoleElement(el: Element, ctx: CollectContext): RoleElement | null {
  const role = el.getAttribute("data-role") ?? "";
  const ordinal = (ctx.ordinals.get(role) ?? 0) + 1;
  ctx.ordinals.set(role, ordinal);
  if (!isLevelRole(role)) {
    addWarning(
      ctx.log,
      "W1",
      `<${el.localName}> #${ordinal} has unknown data-role "${role}"; ignored.`
    );
    return null;
  }
  const item: RoleElement = { el, role, name: nameOf(el, role, ordinal) };
  if (!passesStructure(item, ctx.root, ctx.log)) return null;
  claimId(item, ordinal, ctx);
  warnUnknownAttrs(item, ctx.log);
  return item;
}

/** Role elements in document order that the game reads; the rest is logged and skipped. */
export function collectRoleElements(root: Element, log: LevelIssueLog): RoleElement[] {
  const ctx: CollectContext = { root, log, ordinals: new Map(), seenIds: new Set() };
  return Array.from(root.querySelectorAll("[data-role]")).flatMap(
    (el) => readRoleElement(el, ctx) ?? []
  );
}

interface RefSpec {
  attr: string;
  kind: ContentKind;
  /** What the game uses instead, for the warning text. */
  instead: string;
}

/** A known catalog ID, or undefined (absent, or W4 when malformed / unknown). */
function checkRef(
  item: RoleElement,
  ref: { spec: RefSpec; raw: string | null },
  log: LevelIssueLog
): string | undefined {
  const { spec, raw } = ref;
  if (raw === null) return undefined;
  const id = raw.trim();
  if (CATALOG_ID_RE.test(id) && hasCatalogEntry(spec.kind, id)) return id;
  const problem = CATALOG_ID_RE.test(id)
    ? `unknown ${spec.kind} "${id}"`
    : `${spec.attr}="${raw}" is not a valid ID (lowercase kebab-case)`;
  addWarning(log, "W4", `${item.name}: ${problem}; ${spec.instead}.`);
  return undefined;
}

const readRef = (item: RoleElement, spec: RefSpec, log: LevelIssueLog): string | undefined =>
  checkRef(item, { spec, raw: item.el.getAttribute(spec.attr) }, log);

/** Terrain piece references; the material falls back to the default, the colour to the material's. */
export function readTerrainRefs(
  item: RoleElement,
  log: LevelIssueLog
): Omit<TerrainPiece, "shape"> {
  const fallback = CATALOG_DEFAULTS.material;
  const materialId =
    readRef(
      item,
      { attr: "data-material", kind: "material", instead: `using "${fallback}"` },
      log
    ) ?? fallback;
  const colorId = readRef(
    item,
    { attr: "data-color", kind: "color", instead: "using the material's" },
    log
  );
  const effectId = readRef(
    item,
    { attr: "data-effect", kind: "effect", instead: "using the material's" },
    log
  );
  const soundId = readRef(
    item,
    { attr: "data-sound", kind: "sound", instead: "using the material's" },
    log
  );
  const behaviorId = readRef(
    item,
    { attr: "data-behavior", kind: "behavior", instead: "left out" },
    log
  );
  return {
    materialId,
    ...(colorId !== undefined && { colorId }),
    ...(effectId !== undefined && { effectId }),
    ...(soundId !== undefined && { soundId }),
    ...(behaviorId !== undefined && { behaviorId }),
  };
}

/** Points carry no behaviour in the engine yet; an unknown one is still reported. */
export function checkPointBehavior(item: RoleElement, log: LevelIssueLog): void {
  readRef(item, { attr: "data-behavior", kind: "behavior", instead: "left out" }, log);
}

/** An item ID the point's role can use, or undefined (W4 unknown, W11 item of the other role). */
function checkItem(
  item: RoleElement,
  ref: { spec: RefSpec; raw: string | null; use: ItemUse },
  log: LevelIssueLog
): string | undefined {
  const id = checkRef(item, ref, log);
  if (id === undefined) return undefined;
  const actual = itemUseOf(id);
  if (actual === ref.use) return id;
  addWarning(
    log,
    "W11",
    `${item.name}: "${id}" is a ${actual} item, not a ${ref.use} item; ${ref.spec.instead}.`
  );
  return undefined;
}

/** `data-item` of a collectible spawn when it is a collectible item, else the default collectible. */
export function readCollectibleItem(item: RoleElement, log: LevelIssueLog): string {
  const fallback = CATALOG_DEFAULTS.items.collectible;
  const spec: RefSpec = { attr: "data-item", kind: "item", instead: `using "${fallback}"` };
  const raw = item.el.getAttribute(spec.attr);
  return checkItem(item, { spec, raw, use: "collectible" }, log) ?? fallback;
}

/** What an object element asks for, before the registry clamps it (level-objects D3, D8). */
export interface ObjectRequestFields {
  kind: string;
  variant?: string;
  seed: number;
  rotation?: ObjectTurn;
}

const WHOLE_NUMBER_RE = /^-?\d+$/;

/**
 * An object element's kind, variant and seed. W22: no `data-kind` (null: skipped). W23: a
 * `data-seed` that is not a whole number uses the default seed, hash of the level id and the
 * element's `id` (else its object ordinal), so inserting other trees keeps an id'd tree as is.
 */
export function readObjectRequest(
  item: RoleElement,
  ctx: { levelId: string; ordinal: number },
  log: LevelIssueLog
): ObjectRequestFields | null {
  const kind = item.el.getAttribute("data-kind")?.trim() ?? "";
  if (kind === "") {
    addWarning(log, "W22", `${item.name} has no data-kind; ignored.`);
    return null;
  }
  const variant = item.el.getAttribute("data-variant")?.trim();
  const seed = readSeed(item, ctx, log);
  return { kind, ...(variant ? { variant } : {}), seed, ...turnField(item.el) };
}

/** `data-seed`, else one of its own from the level and the element's id or place (D8). */
function readSeed(
  item: RoleElement,
  ctx: { levelId: string; ordinal: number },
  log: LevelIssueLog
): number {
  // Separate namespaces, so id="3" and the third object without an id seed differently.
  const id = item.el.getAttribute("id");
  const ref = id ? `id:${id}` : String(ctx.ordinal);
  const fallbackSeed = hashSeed(`${ctx.levelId}#${ref}`);
  const rawSeed = item.el.getAttribute("data-seed");
  let seed = fallbackSeed;
  if (rawSeed !== null) {
    if (WHOLE_NUMBER_RE.test(rawSeed.trim())) seed = Number(rawSeed.trim()) >>> 0;
    else
      addWarning(
        log,
        "W23",
        `${item.name}: data-seed="${rawSeed}" is not a whole number; using the default seed.`
      );
  }
  return seed;
}

/**
 * One `dressing` element (planet-decor D1): what it draws on the ground, or null with W30 when its
 * kind is unknown or it moves (a pattern stays where it was laid).
 */
export function readDressingElement(
  item: RoleElement,
  ctx: { levelId: string; ordinal: number; shape: Shape2D },
  log: LevelIssueLog
): LevelDressing | null {
  const { el, name } = item;
  if (el.closest("[data-motion]")) {
    addWarning(log, "W30", `${name}: dressing can't lie on a moving part; ignored.`);
    return null;
  }
  const placed = placeDressing({
    shape: ctx.shape,
    attr: (attr) => el.getAttribute(`data-${attr}`),
    isColor: (id) => hasCatalogEntry("color", id),
    seed: readSeed(item, { levelId: `${ctx.levelId}#dressing`, ordinal: ctx.ordinal }, log),
  });
  if (!placed) {
    const kind = el.getAttribute("data-kind") ?? "";
    addWarning(log, "W30", `${name}: no dressing "${kind}" for a <${el.localName}>; ignored.`);
    return null;
  }
  for (const note of placed.notes) addWarning(log, "W30", `${name}: ${note}.`);
  return placed;
}

/** One `stream` element (planet-decor D8), or null; W31 for everything left out or changed. */
export function readStreamElement(
  item: RoleElement,
  ctx: { isGround: (at: Vec2) => boolean; drains: readonly GravitySource[] },
  log: LevelIssueLog
): Stream | null {
  const { el, name } = item;
  const { stream, notes } = placeStream({
    path: el.getAttribute("d") ?? "",
    width: el.getAttribute("stroke-width"),
    speed: el.getAttribute("data-speed"),
    colorId: el.getAttribute("data-color"),
    isColor: (id) => hasCatalogEntry("color", id),
    ...ctx,
  });
  for (const note of notes) addWarning(log, "W31", `${name}: ${note}.`);
  return stream;
}
