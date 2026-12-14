const median = (xs) => {
  const s = xs.filter((x) => x != null).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const sum = (xs) => xs.reduce((a, b) => a + (b || 0), 0);

export function summarise(runs) {
  return [...new Set(runs.map((r) => r.model))].map((model) => {
    const rs = runs.filter((r) => r.model === model);
    return {
      model, tasks: rs.length,
      success: rs.filter((r) => r.success).length,
      validJson: rs.filter((r) => r.validJsonFirstTry).length,
      retries: rs.filter((r) => r.retried).length,
      firstText: median(rs.map((r) => r.firstTextSeconds)),
      latency: median(rs.map((r) => r.seconds)),
      cost: sum(rs.map((r) => r.costUsd)),
      priced: rs.filter((r) => r.costUsd != null).length,
    };
  });
}

const rate = (n, of) => `${n}/${of} (${Math.round((100 * n) / of)}%)`;
const secs = (x) => (x == null ? "n/a" : `${x.toFixed(1)} s`);
const cell = (s) => String(s).replace(/\|/g, "\\|").replace(/\s+/g, " ");

export function toMarkdown(rows, runs, date) {
  const table = rows.map((r) => `| ${r.model} | ${rate(r.success, r.tasks)} | ${rate(r.validJson, r.tasks)} | ${r.retries} | ${secs(r.firstText)} | ${secs(r.latency)} | ${r.priced ? `$${(r.cost / r.priced).toFixed(4)}` : "n/a"} |`);
  const samples = runs.map((r) => `| ${cell(r.title)} | ${r.model} | ${r.comments ? r.comments.map((c) => cell(`${c.timestamp} ${c.comment}`)).join("<br>") : cell(`Failed: ${r.error || r.validationErrors.at(-1)}`)} |`);
  return `# Results

Run on ${date}: ${rows[0].tasks} videos, two models, one run each.

| Model | Success | Valid JSON, first try | Retries | First text (median) | Full reply (median) | Cost per video |
|---|---|---|---|---|---|---|
${table.join("\n")}

- **Success**: ends with three comments that follow the schema, at three different moments that exist in the video, after at most one retry. It does not measure how funny they are; judge that from the comments below.
- **Valid JSON, first try**: the first reply parses and follows the schema.
- **Full reply** includes the retry when there was one. Pauses for rate limits are not counted.
- **Cost** is an estimate from the tokens used, at Google's paid list price. On the free tier the actual charge is $0.

## What each model wrote

| Video | Model | Comments |
|---|---|---|
${samples.join("\n")}
`;
}
