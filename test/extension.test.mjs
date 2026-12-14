import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { validateReply, schemaForApi, partialComments, displayTime } from "../extension/lib/schema.js";
import { videoIdFromUrl } from "../extension/lib/youtube.js";
import { generateComments } from "../extension/lib/comments.js";
import { summarise, toMarkdown } from "../bench/report.mjs";

const reply = (...times) => JSON.stringify({ comments: times.map((t) => ({ timestamp: t, comment: `The look at this "moment" 😭 \\ ${t}` })) });
const good = reply("00:03", "00:07", "00:15");
const video = { id: "jNQXAC9IVRw", title: "Me at the zoo", seconds: 19 };

let requests, replies;
beforeEach(() => {
  requests = []; replies = [];
  globalThis.fetch = async (url, init) => {
    requests.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    const next = replies.shift();
    if (next instanceof Response) return next;
    const events = [
      { event_type: "step.start", index: 0, step: { type: "thought" } },
      { event_type: "step.delta", index: 0, delta: { type: "thought_signature", signature: "x" } },
      ...next.match(/[\s\S]{1,9}/gu).map((text) => ({ event_type: "step.delta", index: 1, delta: { type: "text", text } })),
      { event_type: "interaction.completed", interaction: { status: "completed", usage: { total_input_tokens: 1000, total_output_tokens: 100, total_thought_tokens: 50 } } },
    ];
    const bytes = new TextEncoder().encode(events.map((e) => `event: ${e.event_type}\ndata: ${JSON.stringify(e)}\n\n`).join("") + "event: done\ndata: [DONE]\n\n");
    return new Response(new ReadableStream({
      start(c) { for (let i = 0; i < bytes.length; i += 7) c.enqueue(bytes.slice(i, i + 7)); c.close(); },   // cuts lines and emoji
    }));
  };
});
const run = (extra) => generateComments({ apiKey: "k", model: "gemini-3.8-flash", video, ...extra });

test("only YouTube videos count", () => {
  assert.equal(videoIdFromUrl("https://www.youtube.com/watch?v=jNQXAC9IVRw&t=3s"), "jNQXAC9IVRw");
  assert.equal(videoIdFromUrl("https://www.youtube.com/shorts/jNQXAC9IVRw"), "jNQXAC9IVRw");
  for (const u of ["https://www.youtube.com/", "https://www.youtube.com/@jawed", "https://example.com/watch?v=jNQXAC9IVRw", undefined]) assert.equal(videoIdFromUrl(u), null);
});

test("validation catches what the assignment asks for", () => {
  assert.equal(validateReply(good, 19).comments.length, 3);
  assert.equal(validateReply("{oops", 19).schemaValid, false);
  assert.match(validateReply(reply("00:03", "00:07"), 19).errors[0], /at least 3/);
  assert.match(validateReply(reply("3s", "00:07", "00:09"), 19).errors[0], /does not match/);
  assert.match(validateReply('{"comments":[],"x":1}', 19).errors.join(), /not allowed/);
  const late = validateReply(reply("00:03", "00:07", "00:50"), 19);
  assert.equal(late.schemaValid, true);
  assert.match(late.errors[0], /after the end \(0:19\)/);
  assert.match(validateReply(reply("00:03", "0:03", "00:09"), 19).errors[0], /used twice/);
});

test("the request sends the video, the schema and stream: true", async () => {
  replies = [good];
  await run();
  const { url, headers, body } = requests[0];
  assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/interactions");
  assert.equal(headers["x-goog-api-key"], "k");
  assert.equal(body.stream, true);
  assert.deepEqual(body.input[0], { type: "video", uri: "https://www.youtube.com/watch?v=jNQXAC9IVRw", resolution: "low" });
  assert.equal(body.response_format.mime_type, "application/json");
  assert.deepEqual(body.response_format.schema, schemaForApi());
  assert.doesNotMatch(JSON.stringify(body.response_format), /"pattern"|minLength|maxLength/);
});

test("text streams in and a valid reply needs one request", async () => {
  replies = [good];
  const seen = [];
  const r = await run({ onUpdate: (u) => seen.push(u.text) });
  assert.ok(seen.length > 5);
  assert.equal(seen.at(-1), good);
  assert.equal(requests.length, 1);
  assert.equal(r.comments.length, 3);
  assert.equal(r.cost.toFixed(7), ((1000 * 0.75 + 150 * 3.75) / 1e6).toFixed(7));
});

test("an invalid reply is retried once with the error message", async () => {
  replies = [reply("00:03", "00:07", "00:50"), good];
  const r = await run();
  assert.equal(requests.length, 2);
  assert.match(requests[1].body.input[1].text, /Validation error:\n.*00:50 is after the end/);
  assert.equal(r.comments.length, 3);
  assert.equal(r.usage.input, 2000);
});

test("two invalid replies give up after one retry", async () => {
  replies = ["not json", "still not json"];
  const r = await run();
  assert.equal(requests.length, 2);
  assert.equal(r.comments, null);
});

test("API errors and cut-off streams are reported", async () => {
  replies = [new Response('{"error":{"message":"API key not valid"}}', { status: 400 })];
  await assert.rejects(run(), (e) => e.status === 400 && e.message === "API key not valid");
  replies = [new Response('data: {"event_type":"step.delta","delta":{"type":"text","text":"{"}}\n\n')];
  await assert.rejects(run(), /closed before/);
});

test("long videos are cut at 30 minutes", async () => {
  replies = [good];
  await run({ video: { ...video, seconds: 7200 } });
  assert.deepEqual(requests[0].body.input[0].processing, { type: "static", start_offset: "0s", end_offset: "1800s" });
});

test("every cut of a reply is readable or skipped, never wrong", () => {
  const final = JSON.parse(good).comments;
  let most = 0;
  for (let i = 0; i <= good.length; i++) {
    const part = partialComments(good.slice(0, i));
    if (!part) continue;
    most = Math.max(most, part.length);
    part.forEach((c, k) => assert.ok(final[k].comment.startsWith(c.comment.replace(/[\ud800-\udbff]$/, "")), c.comment));
  }
  assert.equal(most, 3);
});

test("timestamps read the way YouTube links them", () => {
  assert.equal(displayTime("01:07"), "1:07");
  assert.equal(displayTime("62:03"), "1:02:03");
});

test("the results table counts correctly", () => {
  const base = { model: "m", title: "a|b", comments: JSON.parse(good).comments, validationErrors: [] };
  const runs = [
    { ...base, success: true, validJsonFirstTry: true, retried: false, seconds: 4, firstTextSeconds: 2, costUsd: 0.002 },
    { ...base, success: false, validJsonFirstTry: false, retried: false, seconds: null, firstTextSeconds: null, costUsd: null, comments: null, error: "boom" },
  ];
  const md = toMarkdown(summarise(runs), runs, "2026-12-14");
  assert.match(md, /\| m \| 1\/2 \(50%\) \| 1\/2 \(50%\) \| 0 \| 2\.0 s \| 4\.0 s \| \$0\.0020 \|/);
  assert.match(md, /Failed: boom/);
});
