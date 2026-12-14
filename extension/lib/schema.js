// The JSON the model must return, and the checks every reply goes through.

export const COMMENTS_SCHEMA = {
  type: "object",
  properties: {
    comments: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: {
        type: "object",
        properties: {
          timestamp: {
            type: "string",
            pattern: "^\\d{1,3}:[0-5]\\d$",
            description: "The moment the joke is about, as MM:SS from the start of the video, e.g. 01:07",
          },
          comment: {
            type: "string",
            minLength: 5,
            maxLength: 220,
            description: "The funny comment, without the timestamp in it",
          },
        },
        required: ["timestamp", "comment"],
        additionalProperties: false,
      },
    },
  },
  required: ["comments"],
  additionalProperties: false,
};

// Gemini ignores or does not document these keywords, so they are left out of
// the request and checked here instead.
const LOCAL_ONLY = new Set(["pattern", "minLength", "maxLength"]);

export function schemaForApi(node = COMMENTS_SCHEMA) {
  if (Array.isArray(node)) return node.map(schemaForApi);
  if (!node || typeof node !== "object") return node;
  return Object.fromEntries(Object.entries(node)
    .filter(([k]) => !LOCAL_ONLY.has(k))
    .map(([k, v]) => [k, schemaForApi(v)]));
}

const typeOf = (v) => (Array.isArray(v) ? "array" : v === null ? "null" : typeof v);

/** Checks a value against the schema keywords used above. Returns error messages. */
export function schemaErrors(value, schema = COMMENTS_SCHEMA, path = "reply") {
  if (typeOf(value) !== schema.type) return [`${path} must be ${schema.type}, got ${typeOf(value)}`];
  const errors = [];
  if (schema.type === "object") {
    for (const k of schema.required || []) if (!Object.hasOwn(value, k)) errors.push(`${path}.${k} is missing`);
    for (const [k, v] of Object.entries(value)) {
      if (Object.hasOwn(schema.properties, k)) errors.push(...schemaErrors(v, schema.properties[k], `${path}.${k}`));
      else if (schema.additionalProperties === false) errors.push(`${path}.${k} is not allowed`);
    }
  } else if (schema.type === "array") {
    if (value.length < schema.minItems) errors.push(`${path} needs at least ${schema.minItems} items, got ${value.length}`);
    if (value.length > schema.maxItems) errors.push(`${path} allows at most ${schema.maxItems} items, got ${value.length}`);
    value.forEach((v, i) => errors.push(...schemaErrors(v, schema.items, `${path}[${i}]`)));
  } else if (schema.type === "string") {
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(`${path} "${value}" does not match ${schema.pattern}`);
    if (value.trim().length < (schema.minLength ?? 0)) errors.push(`${path} is too short`);
    if (value.length > (schema.maxLength ?? Infinity)) errors.push(`${path} is longer than ${schema.maxLength} characters`);
  }
  return errors;
}

export function toSeconds(timestamp) {
  const [m, s] = timestamp.split(":").map(Number);
  return m * 60 + s;
}

/** How commenters write it, and what YouTube turns into a link: 1:07, 1:02:03. */
export function displayTime(timestamp) {
  const t = toSeconds(timestamp);
  const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = String(t % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/**
 * Validates one whole reply. `schemaValid` is the valid-JSON measure: it
 * parses and follows the schema. `errors` also covers what a schema can't say:
 * the moments must exist in the video and be different from each other.
 */
export function validateReply(text, videoSeconds) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { schemaValid: false, errors: [`reply is not valid JSON: ${e.message}`], comments: null };
  }
  const errors = schemaErrors(data);
  if (errors.length) return { schemaValid: false, errors, comments: null };
  const seen = new Set();
  data.comments.forEach(({ timestamp }, i) => {
    const t = toSeconds(timestamp);
    if (videoSeconds && t > videoSeconds) {
      errors.push(`reply.comments[${i}].timestamp ${timestamp} is after the end (${Math.floor(videoSeconds / 60)}:${String(videoSeconds % 60).padStart(2, "0")})`);
    }
    if (seen.has(t)) errors.push(`reply.comments[${i}].timestamp ${timestamp} is used twice; use three different moments`);
    seen.add(t);
  });
  return { schemaValid: true, errors, comments: errors.length ? null : data.comments };
}

/** The comments readable so far in a reply that is still arriving. */
export function partialComments(text) {
  const closers = [];
  let inString = false, escaped = false;
  for (const c of text) {
    if (inString) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "{") closers.push("}");
    else if (c === "[") closers.push("]");
    else if (c === "}" || c === "]") closers.pop();
  }
  // Close what is open; if the cut is mid-key or mid-escape, step back a little.
  const tail = closers.reverse().join("");
  const body = inString ? (escaped ? text.slice(0, -1) : text).replace(/\\u[\da-f]{0,3}$/i, "") + '"' : text.replace(/,\s*$/, "");
  for (const attempt of [body + tail, `${body}:null${tail}`, `${body}null${tail}`]) {
    try {
      const list = JSON.parse(attempt)?.comments;
      return Array.isArray(list) ? list.filter((c) => c && typeof c.timestamp === "string" && typeof c.comment === "string") : [];
    } catch { /* try the next way of closing it */ }
  }
  return null;   // not readable at this exact cut; keep what is on screen
}
