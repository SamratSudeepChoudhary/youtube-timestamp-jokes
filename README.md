# Timestamp Jokes for YouTube

A Chrome extension that watches the YouTube video you're on and writes 3 funny comments, each tied to a moment in it, like the ones that end up at the top of the comment section. The button only works on YouTube videos and Shorts.

It never posts anything. You copy the comment you like and post it yourself.

**Demo video:** https://youtu.be/saW0xkY2YGE

## Results

8 public videos, one run each, on 14 December 2026:

| Model | Success | Valid JSON, first try | Retries | First text (median) | Full reply (median) | Cost per video |
|---|---|---|---|---|---|---|
| gemini-3.8-flash | 8/8 (100%) | 8/8 (100%) | 0 | 7.3 s | 8.1 s | $0.0142 |
| gemini-3.5-flash-lite | 8/8 (100%) | 8/8 (100%) | 0 | 4.4 s | 4.6 s | $0.0058 |

Both models passed every task, so no retry was needed in this run; the tests cover the retry. Flash-Lite was faster and cost less than half as much. Cost is estimated at list price; the free tier charges nothing. [RESULTS.md](RESULTS.md) has the definitions and every comment both models wrote.

## Install

1. Download this repository (Code > Download ZIP) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `extension` folder.
4. Open a YouTube video and click the extension's button. The first time, paste a Gemini API key, free from [Google AI Studio](https://aistudio.google.com/apikey).

Click a timestamp to jump to that moment. Open **JSON reply** to see what the model returned.

## How it works

| Requirement | How | Where |
|---|---|---|
| Gemini Flash | The public YouTube link goes straight to the Gemini Interactions API as video input; nothing is downloaded | `extension/lib/comments.js` |
| Streaming | Server-sent events; comments are drawn while the JSON is still arriving | `extension/lib/gemini.js`, `partialComments` in `schema.js` |
| JSON with a schema | The schema is sent as `response_format` | `extension/lib/schema.js` |
| Validate every reply | Checked against the schema, then for timestamps past the end of the video or used twice | `validateReply` in `schema.js` |
| Retry once with the error | The rejected reply and its error message go back to the model, one time | `extension/lib/comments.js` |
| Baseline on two models | 8 public videos on `gemini-3.8-flash` and `gemini-3.5-flash-lite`, through the extension's own code | `bench/` |

A reply looks like this:

```json
{
  "comments": [
    { "timestamp": "00:18", "comment": "..." },
    { "timestamp": "00:43", "comment": "..." },
    { "timestamp": "01:57", "comment": "..." }
  ]
}
```

## Run the tests and the benchmark

Needs Node 20.12 or newer. There is nothing to install.

```bash
npm test                # no key needed, Gemini is faked
cp .env.example .env    # then put your key in .env
npm run bench
```

## Limits

- Gemini can only watch public videos, not private, unlisted or live ones.
- For videos over 30 minutes, only the first 30 minutes are watched.
- The free tier allows 8 hours of YouTube video a day, plus rate limits.

## Privacy

The API key is stored in your browser and sent only to Google. `.env` is in `.gitignore`, so the benchmark key is not committed. Gemini receives the video link, its title and, when you ask for more, the earlier comments.
