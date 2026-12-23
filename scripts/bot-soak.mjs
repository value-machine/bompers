#!/usr/bin/env node
/**
 * Plays many bot-versus-bot rounds without a screen and prints the balance and trouble tables.
 * Not part of the test suite: run it by hand (`pnpm soak:bots`).
 *
 *   pnpm soak:bots [--rounds 10] [--bots 2] [--skill 0.7] [--levels start-arena,slush-bowl]
 *                  [--seed 1] [--workers 4] [--out report.md]
 *
 * The rounds run in worker processes. Each loads the TypeScript game through Vite's SSR loader
 * and gives Node jsdom's DOMParser for the level files; both are already dev dependencies.
 */
import { fork } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const SELF = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(SELF), "..");
const LEVELS_DIR = path.join(ROOT, "public/levels");

/** Runs `use` with the bot-soak feature loaded from source. */
async function withSoak(use) {
  const { createServer } = await import("vite");
  const { JSDOM } = await import("jsdom");
  globalThis.DOMParser = new JSDOM("").window.DOMParser;
  const server = await createServer({
    root: ROOT,
    appType: "custom",
    logLevel: "error",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    return await use(await server.ssrLoadModule("/src/features/bot-soak/api/botSoakApi.ts"));
  } finally {
    await server.close();
  }
}

/** A worker plays one round per message and answers with its result. */
async function runWorker() {
  await withSoak(async (soak) => {
    process.on("message", ({ level, ...args }) => {
      const text = readFileSync(path.join(LEVELS_DIR, `${level}.html`), "utf8");
      process.send({ result: soak.playLevelText(text, args) });
    });
    process.send({ ready: true });
    await new Promise((resolve) => process.once("disconnect", resolve));
  });
  process.exit(0);
}

/** Hands the jobs to `count` workers, one at a time each; results in job order. */
function playAll(jobs, count) {
  const results = new Array(jobs.length);
  let next = 0;
  const work = () =>
    new Promise((resolve, reject) => {
      const child = fork(SELF, ["--worker"], { cwd: ROOT });
      let current = -1;
      child.on("message", ({ result }) => {
        if (result) results[current] = result;
        if (next >= jobs.length) {
          child.disconnect();
          return;
        }
        current = next++;
        child.send(jobs[current]);
      });
      child.on("error", reject);
      child.on("exit", (code) =>
        code === 0 ? resolve() : reject(new Error(`Worker stopped (${code}) on job ${current}`))
      );
    });
  return Promise.all(Array.from({ length: Math.min(count, jobs.length) }, work)).then(
    () => results
  );
}

/** A number option inside its range, or a clear error. */
function numberOption(values, name, { min, max, whole = true }) {
  const value = Number(values[name]);
  const fits = Number.isFinite(value) && value >= min && value <= max;
  if (fits && (!whole || Number.isInteger(value))) return value;
  throw new Error(
    `--${name} must be a ${whole ? "whole " : ""}number from ${min} to ${max}, not "${values[name]}"`
  );
}

async function main() {
  const builtIn = readdirSync(LEVELS_DIR).map((file) => path.basename(file, ".html"));
  const { values } = parseArgs({
    options: {
      rounds: { type: "string", default: "10" },
      bots: { type: "string", default: "2" },
      skill: { type: "string", default: "0.7" },
      levels: { type: "string", default: builtIn.join(",") },
      seed: { type: "string", default: "1" },
      workers: { type: "string", default: String(Math.min(4, availableParallelism())) },
      out: { type: "string" },
    },
  });
  const rounds = numberOption(values, "rounds", { min: 1, max: 10_000 });
  const bots = numberOption(values, "bots", { min: 2, max: 4 });
  const skill = numberOption(values, "skill", { min: 0, max: 1, whole: false });
  const seed = numberOption(values, "seed", { min: 0, max: 1e6 });
  const levels = values.levels.split(",");
  const unknown = levels.filter((level) => !builtIn.includes(level));
  if (unknown.length > 0) throw new Error(`No such level: ${unknown.join(", ")}`);

  const jobs = levels.flatMap((level) =>
    Array.from({ length: rounds }, (_, i) => ({ level, seed: seed + i, bots, skill }))
  );
  const started = Date.now();
  const results = await playAll(jobs, numberOption(values, "workers", { min: 1, max: 64 }));
  const body = await withSoak(async (soak) => soak.soakReport(results));
  const setup = `${rounds} rounds per level · ${bots} bots · skill ${skill} · seeds ${seed}–${seed + rounds - 1}`;
  const report = `# Bot soak\n\n${setup} · played in ${Math.round((Date.now() - started) / 1000)} s\n\n${body}\n`;
  console.log(report);
  if (values.out) writeFileSync(values.out, report);
}

await (process.argv.includes("--worker") ? runWorker() : main());
