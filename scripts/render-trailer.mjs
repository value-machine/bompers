#!/usr/bin/env node
/**
 * Trailer capture: opens the dev server's director page (`?director=trailer`) in headless
 * Chromium, draws every frame of the cut at a fixed 1/60 s and writes them as PNGs, plus the
 * sound cues the game played (sounds.json) for the mix. Needs `pnpm dev` running.
 *
 * Usage: node scripts/render-trailer.mjs --out <dir> [--url http://localhost:5173]
 *          [--width 1920] [--only <shotId,...>] [--every <n>] [--probe <n>]
 * `--every n` keeps every n-th frame (quick contact sheets); the sim still runs every frame.
 * `--probe n` prints a text summary of the round every n-th frame (for tuning a shot's script);
 * `--every 0` captures nothing.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";

// Playwright is the machine's pre-installed copy (not a project dependency): resolve it by require.
const { chromium } = createRequire(import.meta.url)("playwright");

function readArgs(argv) {
  const args = { url: "http://localhost:5173", width: "1920", every: "1" };
  for (let i = 0; i < argv.length; i += 2) args[argv[i].replace(/^--/, "")] = argv[i + 1];
  if (!args.out) throw new Error("--out <dir> is required");
  return args;
}

const args = readArgs(process.argv.slice(2));
const every = Number(args.every);
const only = args.only ? new Set(args.only.split(",")) : null;
mkdirSync(args.out, { recursive: true });

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on("pageerror", (error) => console.error("page error:", error.message));
page.on("console", (msg) => {
  if (msg.type() === "error" || msg.type() === "warning") console.error(`[${msg.type()}]`, msg.text());
});
await page.goto(`${args.url}/?director=trailer&width=${args.width}`);
await page.waitForFunction(() => window.__director !== undefined, null, { timeout: 120000 });
const plan = await page.evaluate(() => window.__director.plan);

let first = 0;
const started = Date.now();
for (const [index, entry] of plan.entries()) {
  const firstFrame = first;
  first += entry.frames;
  if (only && !only.has(entry.id)) continue;
  await page.evaluate((i) => window.__director.begin(i), index);
  for (let frame = 0; frame < entry.frames; frame += 1) {
    const name = `${String(firstFrame + frame).padStart(5, "0")}.png`;
    // Frames already on disk are simulated but not captured again (a restarted render resumes).
    const keep = every > 0 && frame % every === 0 && !existsSync(join(args.out, name));
    const data = await page.evaluate(
      ([f, k]) => window.__director.frame(f, k),
      [frame, keep]
    );
    if (args.probe && frame % Number(args.probe) === 0) {
      console.log(String(frame).padStart(4), await page.evaluate(() => window.__director.probe()));
    }
    if (!data) continue;
    writeFileSync(join(args.out, name), Buffer.from(data.split(",")[1], "base64"));
  }
  console.log(`${entry.id}: ${entry.frames} frames (${((Date.now() - started) / 1000).toFixed(0)} s)`);
}
const sounds = await page.evaluate(() => window.__director.sounds());
const bank = await page.evaluate(() => window.__director.soundBank());
const soundsFile = only ? `sounds-${[...only].join("+")}.json` : "sounds.json";
writeFileSync(join(args.out, soundsFile), JSON.stringify({ plan, sounds, bank }));
await browser.close();
