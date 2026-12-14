// One video in, three validated comments out. Used by the panel and the benchmark.
import { streamJson, costUsd } from "./gemini.js";
import { schemaForApi, validateReply } from "./schema.js";
import { watchUrl } from "./youtube.js";

// Longer videos are watched up to here, to stay inside free-tier token limits.
export const MAX_SECONDS = 30 * 60;

function buildPrompt({ title, seconds, avoid }) {
  return `You write the kind of YouTube comment that ends up with thousands of likes.

Watch and listen to this video${title ? ` (title: ${JSON.stringify(title)})` : ""} and write exactly 3 funny comments, each about one specific moment.

- Pick three different moments where something visible or audible happens: a face, a pause, a background detail, an odd line, a sudden cut.
- The timestamp is when that moment starts, as MM:SS, and no later than ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}.
- The joke must only make sense at that moment. Never invent something that isn't in the video.
- Sound like a real person typing: short, casual, one or two sentences, under 150 characters. Use a different kind of joke each time. At most one emoji, no hashtags.
- Write in the main language of the video; if there is no speech, use English.
- Tease the situation, never anyone's looks, race, religion, gender, disability or a tragedy. No swearing.
- Leave the timestamp out of the comment text.${avoid?.length ? `\n\nAlready suggested, so find new moments and new jokes:\n${avoid.map((c) => `- ${c.timestamp} ${c.comment}`).join("\n")}` : ""}`;
}

/**
 * Streams, validates, and retries once with the error message if the reply
 * fails validation. onUpdate({text, attempt, errors}) reports progress.
 */
export async function generateComments({ apiKey, model, video, avoid, signal, onUpdate }) {
  const seconds = Math.min(video.seconds, MAX_SECONDS);
  const clip = video.seconds > MAX_SECONDS
    ? { processing: { type: "static", start_offset: "0s", end_offset: `${MAX_SECONDS}s` } } : {};
  const media = { type: "video", uri: watchUrl(video.id), resolution: "low", ...clip };
  const prompt = buildPrompt({ title: video.title, seconds, avoid });

  const usage = { input: 0, output: 0 };
  const attempts = [];
  let errors = [];
  for (let attempt = 1; attempt <= 2; attempt++) {
    const text = attempt === 1 ? prompt : `${prompt}

Your previous reply was rejected.
Previous reply:
${attempts[0].text}
Validation error:
${errors.join("\n")}
Send the corrected JSON.`;
    const reply = await streamJson({
      apiKey, model, signal, schema: schemaForApi(),
      input: [media, { type: "text", text }],
      onText: (t) => onUpdate?.({ text: t, attempt, errors }),
    });
    usage.input += reply.usage.input;
    usage.output += reply.usage.output;
    const check = validateReply(reply.text, seconds);
    attempts.push({ text: reply.text, schemaValid: check.schemaValid, errors: check.errors });
    errors = check.errors;
    if (check.comments) return { comments: check.comments, attempts, usage, cost: costUsd(model, usage) };
    onUpdate?.({ text: "", attempt: attempt + 1, errors });
  }
  return { comments: null, attempts, usage, cost: costUsd(model, usage) };
}
