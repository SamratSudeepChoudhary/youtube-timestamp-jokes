// Gemini Interactions API over plain fetch, always streaming.
// https://ai.google.dev/gemini-api/docs/streaming
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";

// List prices in USD per 1M tokens, checked 14 December 2026. Output includes
// thinking. gemini-3.8-flash doubles on 1 January 2027 ($1.50 / $7.50).
export const MODELS = {
  "gemini-3.8-flash": { label: "Gemini 3.8 Flash (funnier)", input: 0.75, output: 3.75 },
  "gemini-3.5-flash-lite": { label: "Gemini 3.5 Flash-Lite (faster)", input: 0.30, output: 2.50 },
};

export class GeminiError extends Error {
  constructor(message, status) { super(message); this.name = "GeminiError"; this.status = status; }
}

export function costUsd(model, usage) {
  const p = MODELS[model];
  return (usage.input * p.input + usage.output * p.output) / 1e6;
}

/**
 * Streams one reply. Calls onText(allTextSoFar) as it arrives and returns
 * {text, usage: {input, output}}.
 */
export async function streamJson({ apiKey, model, input, schema, signal, onText }) {
  const resp = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      model, input,
      stream: true,
      store: false,
      generation_config: { thinking_level: "low" },
      response_format: { type: "text", mime_type: "application/json", schema },
    }),
    signal,
  });
  if (!resp.ok) {
    const body = await resp.text();
    let message = `HTTP ${resp.status}`;
    try { const j = JSON.parse(body); message = (Array.isArray(j) ? j[0] : j).error.message || message; } catch { /* keep the status */ }
    throw new GeminiError(message, resp.status);
  }

  const reader = resp.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "", text = "", finished = null;
  for (;;) {
    const { value, done } = await reader.read();
    buffer += done ? "\n" : value;
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      const data = line.startsWith("data:") ? line.slice(5).trim() : "";
      if (!data || data === "[DONE]") continue;
      const event = JSON.parse(data);
      if (event.event_type === "error") throw new GeminiError(event.error?.message || "The stream failed", 500);
      if (event.event_type === "step.delta" && event.delta?.type === "text") {
        text += event.delta.text;
        onText?.(text);
      }
      if (event.event_type === "interaction.completed") finished = event.interaction;
    }
    if (done) break;
  }
  if (!finished) throw new GeminiError("The connection closed before the reply was complete", 0);
  const u = finished.usage || {};
  return { text, usage: { input: u.total_input_tokens || 0, output: (u.total_output_tokens || 0) + (u.total_thought_tokens || 0) } };
}
