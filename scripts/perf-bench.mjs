#!/usr/bin/env node
/**
 * Frame-cost benchmark: steps real level files with four scripted players and times the
 * simulation and every view sync apart, with counts of the work done.
 *
 *   pnpm perf:bench [--scene <id,...>] [--runs 2] [--json <file>]
 *
 * It runs the game's own `stepGame` and `renderGame` in Node, loaded through Vite. The probes are
 * put into the modules as they load, so the game's source carries none.
 *
 * Reading it:
 * - Counts are the same on every machine for the same code; compare those between machines.
 *   Milliseconds only compare two versions of the code on one machine.
 * - There is no GPU and no browser here: this is the cost of our code and of Pixi turning changed
 *   shapes into triangles (`pixi geometry`), never a frame rate. Pixi's batching, text drawing,
 *   the upload and the GPU's own work are not in it. Backdrop bakes are stubbed.
 * - `render, rest` is what `renderGame` does outside the view syncs (camera, feel, knockout step).
 * - Each frame is the cheapest of the measured runs, so most garbage-collection pauses are left
 *   out: a real session has worse single frames than the `worst` here.
 * - Every scene runs once unmeasured first: it warms the code up and builds the shapes the game
 *   shares for the life of the page.
 * - `worst` is one frame and moves by a third between sessions. Before trusting a small gain, run
 *   both versions in turn a few times (`--json`) and compare all the runs.
 * - A scene's first drawn frame builds the whole level; it is reported apart.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import { SCENES } from "./perf-bench-scenes.mjs";
import { frameTotal, mergeRuns, summarize } from "./perf-bench-stats.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FPS = 60;
const VIEWPORT = { width: 1920, height: 1080 };

/** Functions whose calls are counted, by the module that declares them. */
const COUNTED = [
  { file: "arena/services/terrainRenderer.ts", name: "redrawTile", count: "terrain tiles" },
  { file: "fire/services/fireBody.ts", name: "drawTile", count: "fire tiles" },
  { file: "fire/services/fireRenderer.ts", name: "drawScorch", count: "scorch draws" },
  { file: "ice/services/iceRenderer.ts", name: "drawFrostTile", count: "frost tiles" },
  { file: "arena/services/terrainSurfaces.ts", name: "contourValue", count: "field reads" },
];
const RENDERER = "match/services/gameRenderer.ts";

// The DOM the game touches: the level parser reads HTML, and the backdrop and Pixi's text ask for a
// canvas. The canvas takes every call and draws nothing.
const dom = new JSDOM("").window;
const blankContext = new Proxy(
  {},
  {
    get: (known, name) => known[name] ?? (() => blankContext),
    set: (known, name, value) => Boolean((known[name] = value)) || true,
  }
);
dom.HTMLCanvasElement.prototype.getContext = () => blankContext;
Object.assign(globalThis, {
  DOMParser: dom.DOMParser,
  document: dom.document,
  HTMLCanvasElement: dom.HTMLCanvasElement,
});

/** The current frame's measurements; the probes write here. */
let frame = null;

const newFrame = () => ({
  ms: {},
  counts: Object.fromEntries([
    ...COUNTED.map(({ count }) => [count, 0]),
    ["redraws", 0],
    ["vertices", 0],
    ["live textures", 0],
  ]),
});

function timed(part, run) {
  const from = performance.now();
  const result = run();
  frame.ms[part] = (frame.ms[part] ?? 0) + performance.now() - from;
  return result;
}

globalThis.__perfBench = {
  view: (name, sync) => (...args) => timed(name, () => sync(...args)),
  // Fixed arguments, no spread: `contourValue` runs hundreds of thousands of times a frame.
  counted: (count, fn) => (a, b, c) => {
    if (frame) frame.counts[count] += 1;
    return fn(a, b, c);
  },
};

/** Adds the probes to the game's modules as Vite loads them; fails when a probed name is gone. */
const probes = {
  name: "perf-bench-probes",
  enforce: "pre",
  transform(code, id) {
    const file = id.split("?")[0];
    if (file.endsWith(RENDERER)) {
      const call = /(?<!function )\bsync(\w+)View\(/g;
      if (!call.test(code)) throw new Error(`no view syncs found in ${RENDERER}`);
      return code.replace(call, '__perfBench.view("$1", sync$1View)(');
    }
    let out = code;
    for (const { name, count } of COUNTED.filter((probe) => file.endsWith(probe.file))) {
      if (!code.includes(`function ${name}(`)) throw new Error(`no function ${name} in ${file}`);
      out += `\n${name} = __perfBench.counted("${count}", ${name});`;
    }
    return out;
  },
};

async function loadGame(server) {
  const load = (module) => server.ssrLoadModule(`/src/${module}`);
  const [match, levelFile, fireSim, tunables, pixi] = await Promise.all([
    load("features/match/api/matchApi.ts"),
    load("features/level-file/services/levelFileParser.ts"),
    load("features/fire/services/fireSim.ts"),
    load("shared/config/gameTunables.ts"),
    server.ssrLoadModule("pixi.js"),
  ]);
  return { ...match, ...levelFile, ...fireSim, ...tunables, pixi };
}

function readLevel(game, id) {
  const parsed = game.parseLevelFile(readFileSync(`${ROOT}/public/levels/${id}.html`, "utf8"));
  if (!parsed.level) throw new Error(`${id}: ${JSON.stringify(parsed)}`);
  return parsed.level;
}

/** Enough of a Pixi application to draw on: a stage, a screen size and stubbed bakes. */
function headlessApp({ pixi }) {
  const generateTexture = () =>
    new pixi.Texture({ source: new pixi.TextureSource({ width: 64, height: 64 }) });
  return { stage: new pixi.Container(), screen: VIEWPORT, renderer: { generateTexture } };
}

/** What the frame left to do: changed shapes to build, and the textures its display objects hold. */
function readStage({ pixi }, stage) {
  const changed = new Set();
  const textures = new Set();
  const visit = (node) => {
    if (!node.visible) return;
    if (node instanceof pixi.Graphics && node.context.dirty) changed.add(node.context);
    // A text is one texture of its own; Pixi makes it when it first draws the text.
    if (node instanceof pixi.Text) textures.add(node);
    else if (node.texture?.source) textures.add(node.texture.source);
    node.children.forEach(visit);
  };
  visit(stage);
  return { changed, textures };
}

/** Builds the changed shapes' triangles, as Pixi's `GraphicsContextSystem` does before drawing. */
function buildGeometry({ pixi }, contexts) {
  for (const context of contexts) {
    const geometryData = { vertices: [], uvs: [], indices: [] };
    pixi.buildContextBatches(context, { batches: [], geometryData });
    context.dirty = false;
    if (context.instructions.length > 0) frame.counts.redraws += 1;
    frame.counts.vertices += geometryData.vertices.length / 2;
  }
}

/** Runs one scene once; returns its measured frames, the first draw included. */
function runScene(game, scene, level) {
  const tunables = game.DEFAULT_GAME_TUNABLES;
  const state = game.createGameState({ level, tunables });
  const dt = 1 / tunables.sim.stepHz;
  const stepsPerFrame = tunables.sim.stepHz / FPS;
  const step = () => {
    scene.beforeFrame?.(game, state);
    state.round.remainingSeconds = Infinity;
    const inputs = scene.inputs(state.timeSeconds);
    for (let i = 0; i < stepsPerFrame; i += 1) game.stepGame(state, inputs, dt);
  };
  frame = null;
  for (let i = 0; i < scene.skipSeconds * FPS; i += 1) step();
  scene.start?.(game, state);

  const app = headlessApp(game);
  const renderer = game.createGameRenderer(app, state);
  const frames = [];
  for (let i = 0; i <= scene.seconds * FPS; i += 1) {
    frame = newFrame();
    timed("stepGame", step);
    const parts = frameTotal(frame);
    const from = performance.now();
    game.renderGame(renderer, { state, app, dt: 1 / FPS, nowMs: (i * 1000) / FPS });
    frame.ms["render, rest"] = performance.now() - from - (frameTotal(frame) - parts);
    const { changed, textures } = readStage(game, app.stage);
    timed("pixi geometry", () => buildGeometry(game, changed));
    frame.counts["live textures"] = textures.size;
    frames.push(frame);
  }
  if (state.round.phase !== "playing") throw new Error(`${scene.id}: the round is ${state.round.phase}`);
  return frames;
}

const ms = (value) => value.toFixed(2).padStart(9);
const row = (name, cells) => `  ${name.padEnd(18)}${cells.join("")}`;
const statCells = (values, format) => {
  const { median, p95, worst } = summarize(values);
  return [median, p95, worst].map(format);
};

function report(scene, [first, ...frames]) {
  const parts = [...new Set(frames.flatMap((f) => Object.keys(f.ms)))];
  const inPart = (part) => frames.map((f) => f.ms[part] ?? 0);
  parts.sort((a, b) => summarize(inPart(b)).worst - summarize(inPart(a)).worst);
  const worst = frames.reduce((a, b) => (frameTotal(b) > frameTotal(a) ? b : a));
  const inWorst = Object.entries(worst.ms)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([part, value]) => `${part} ${value.toFixed(1)}`);
  const head = (names) => names.map((name) => name.padStart(9));
  console.log(`\n${scene.title} (${scene.id}, ${frames.length} frames)`);
  console.log(row("ms per frame", head(["median", "p95", "worst"])));
  console.log(row("whole frame", statCells(frames.map(frameTotal), ms)));
  for (const part of parts) console.log(row(part, statCells(inPart(part), ms)));
  console.log(row("counts per frame", head(["median", "p95", "worst", "total"])));
  for (const count of Object.keys(first.counts)) {
    const values = frames.map((f) => f.counts[count]);
    const total = count === "live textures" ? "" : String(values.reduce((a, b) => a + b, 0));
    const cells = statCells(values, (v) => String(v).padStart(9));
    console.log(row(count, [...cells, ` ${total.padStart(10)}`]));
  }
  console.log(`  worst frame, ${frames.indexOf(worst)}: ${inWorst.join(" · ")}`);
  console.log(`  first draw (level load): ${frameTotal(first).toFixed(1)} ms`);
}

function readArgs(argv) {
  const args = { runs: "2" };
  for (let i = 0; i < argv.length; i += 2) args[argv[i].replace(/^--/, "")] = argv[i + 1];
  return args;
}

const args = readArgs(process.argv.slice(2));
const wanted = args.scene?.split(",");
const scenes = SCENES.filter((scene) => !wanted || wanted.includes(scene.id));
if (scenes.length === 0) throw new Error(`scenes: ${SCENES.map(({ id }) => id).join(", ")}`);

const server = await createServer({
  root: ROOT,
  configFile: false,
  logLevel: "error",
  appType: "custom",
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { "@": path.join(ROOT, "src") } },
  plugins: [probes],
});
try {
  const game = await loadGame(server);
  const results = {};
  for (const scene of scenes) {
    const level = readLevel(game, scene.level);
    runScene(game, scene, level);
    const runs = Array.from({ length: Number(args.runs) }, () => runScene(game, scene, level));
    results[scene.id] = mergeRuns(runs);
    report(scene, results[scene.id]);
  }
  if (args.json) writeFileSync(args.json, JSON.stringify(results));
} finally {
  await server.close();
}
