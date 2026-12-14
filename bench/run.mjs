// Runs every video in tasks.json on both models, through the same code the
// extension uses, and writes results.json and RESULTS.md.
//   npm run bench              all tasks
//   npm run bench -- --limit 1 a quick check that writes nothing
import { readFileSync, writeFileSync } from "node:fs";
import { generateComments } from "../extension/lib/comments.js";
import { MODELS } from "../extension/lib/gemini.js";
import { summarise, toMarkdown } from "./report.mjs";

const root = new URL("../", import.meta.url);
try { process.loadEnvFile(new URL(".env", root)); } catch { /* the variable may be set already */ }
const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) { console.error("Put your key in .env first (see .env.example)."); process.exit(1); }

const at = process.argv.indexOf("--limit");
const limit = at > 0 ? Number(process.argv[at + 1]) : Infinity;
const tasks = JSON.parse(readFileSync(new URL("tasks.json", import.meta.url))).slice(0, limit);
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));

async function runTask(model, task) {
  // Rate limits and server errors say nothing about the model, so the task is
  // started again after a pause. Only the final run is timed.
  for (let restarts = 0; ; restarts++) {
    const start = performance.now();
    let firstText = null;
    try {
      const r = await generateComments({
        apiKey, model, video: task, signal: AbortSignal.timeout(180_000),
        onUpdate: ({ text }) => { if (text) firstText ??= performance.now() - start; },
      });
      return {
        model, video: task.id, title: task.title, success: !!r.comments,
        validJsonFirstTry: r.attempts[0].schemaValid, retried: r.attempts.length > 1,
        seconds: (performance.now() - start) / 1000, firstTextSeconds: firstText / 1000,
        usage: r.usage, costUsd: r.cost, restarts, comments: r.comments,
        validationErrors: r.attempts.flatMap((a) => a.errors),
      };
    } catch (e) {
      const temporary = e.status === 429 || e.status >= 500;
      if (temporary && restarts < 3) { console.log(`    ${e.message.slice(0, 120)} Waiting…`); await wait(30 * (restarts + 1)); continue; }
      if ([400, 401, 403].includes(e.status) && /api key/i.test(e.message)) throw e;
      return {
        model, video: task.id, title: task.title, success: false, validJsonFirstTry: false, retried: false,
        seconds: null, firstTextSeconds: null, usage: null, costUsd: null, restarts, comments: null, error: e.message,
      };
    }
  }
}

const runs = [];
for (const task of tasks) {
  for (const model of Object.keys(MODELS)) {
    const r = await runTask(model, task);
    runs.push(r);
    console.log(`${r.success ? "ok  " : "FAIL"} ${model.padEnd(22)} ${task.title}  ${r.seconds?.toFixed(1) ?? "-"} s  ${r.error || r.validationErrors.join("; ")}`);
    await wait(6);
  }
}

const date = new Date().toISOString().slice(0, 10);
const markdown = toMarkdown(summarise(runs), runs, date);
if (limit === Infinity) {
  writeFileSync(new URL("results.json", import.meta.url), JSON.stringify({ date, runs }, null, 2) + "\n");
  writeFileSync(new URL("RESULTS.md", root), markdown);
}
console.log(`\n${markdown}`);
