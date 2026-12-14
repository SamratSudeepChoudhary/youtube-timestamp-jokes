import { MODELS } from "./lib/gemini.js";
import { generateComments, MAX_SECONDS } from "./lib/comments.js";
import { partialComments, displayTime, toSeconds } from "./lib/schema.js";
import { videoIdFromUrl, readPlayer, seekPlayer } from "./lib/youtube.js";

const $ = (id) => document.getElementById(id);
const tabId = Number(new URLSearchParams(location.search).get("tab"));
const DEFAULT_MODEL = "gemini-3.8-flash";

let shown = { id: null, comments: [] };   // the video on screen and every comment suggested for it
let run = null;                           // AbortController of the request in flight

const settings = async () => {
  const s = await chrome.storage.local.get(["apiKey", "model"]);
  return { apiKey: s.apiKey || "", model: MODELS[s.model] ? s.model : DEFAULT_MODEL };
};

function status(text, isError = false) {
  $("status").textContent = text;
  $("status").classList.toggle("error", isError);
}

function offer(label) {
  $("go").textContent = label;
  $("go").hidden = false;
}

function showSettings(open) {
  $("settings").hidden = !open;
  $("toggle-settings").setAttribute("aria-expanded", open);
}

// ------------------------------------------------------------ the page
async function inPage(func, args) {
  const [res] = await chrome.scripting.executeScript({ target: { tabId }, world: "MAIN", func, args });
  return res?.result;
}

const currentVideoId = async () => videoIdFromUrl((await chrome.tabs.get(tabId)).url);

/** The player needs a moment after YouTube switches to another video. */
async function readVideo(id) {
  for (let i = 0; i < 20; i++) {
    const v = await inPage(readPlayer, [id]);
    if (v) return { id, ...v };
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error("Couldn't read this video. Reload the YouTube page and try again.");
}

// ------------------------------------------------------------ comments
function draw(comments, finished, videoId) {
  $("comments").replaceChildren(...comments.map(({ timestamp, comment }) => {
    const li = document.createElement("li");
    const p = document.createElement("p");
    const ready = /^\d+:\d\d$/.test(timestamp);
    const label = ready ? displayTime(timestamp) : timestamp;
    const time = document.createElement("button");
    time.className = "time";
    time.textContent = label;
    time.title = "Jump to this moment";
    time.disabled = !finished;
    time.onclick = () => inPage(seekPlayer, [videoId, toSeconds(timestamp)]);
    p.append(time, ` ${comment}`);
    li.append(p);
    if (finished) {
      const copy = document.createElement("button");
      copy.textContent = "Copy comment";
      copy.onclick = async () => {
        await navigator.clipboard.writeText(`${label} ${comment}`);
        copy.textContent = "Copied";
        setTimeout(() => { copy.textContent = "Copy comment"; }, 1500);
      };
      li.append(copy);
    }
    return li;
  }));
}

async function generate() {
  if (run) return;
  const ctrl = run = new AbortController();
  $("go").hidden = true;
  $("raw").hidden = true;
  try {
    const { apiKey, model } = await settings();
    if (!apiKey) {
      showSettings(true);
      status("Add your Gemini API key to start.");
      return;
    }
    const id = await currentVideoId();
    if (!id) { status("Open a YouTube video to use this."); return; }
    if (id !== shown.id) shown = { id, comments: [] };
    $("comments").replaceChildren();
    status("Reading the video…");

    const video = await readVideo(id);
    if (ctrl.signal.aborted) return;
    $("title").textContent = video.title;
    if (video.isHidden) throw new Error("Gemini can only watch public videos, and this one is private or unlisted.");
    if (video.isLive || !video.seconds) throw new Error("This is a live stream. Try again once it has ended.");

    const long = video.seconds > MAX_SECONDS ? ` the first ${MAX_SECONDS / 60} minutes of` : "";
    status(`Gemini is watching${long} the video…`);
    $("json").textContent = "";
    $("raw").hidden = false;
    $("stats").textContent = "";
    const started = performance.now();

    const result = await generateComments({
      apiKey, model, video, avoid: shown.comments, signal: ctrl.signal,
      onUpdate({ text, attempt, errors }) {
        if (attempt > 2) return;
        $("json").textContent = text;
        if (!text) status(`That reply failed the check (${errors[0]}). Asking once more…`);
        else if (attempt === 1) status("Writing…");
        const soFar = partialComments(text);
        if (soFar) draw(soFar, false, id);
      },
    });

    const secs = ((performance.now() - started) / 1000).toFixed(1);
    const tries = result.attempts.length === 1 ? "valid first time" : result.comments ? "valid after 1 retry" : "invalid twice";
    $("stats").textContent = `${model}, ${tries}, ${secs} s, about $${result.cost.toFixed(4)} at list price`;
    if (!result.comments) {
      $("comments").replaceChildren();
      throw new Error(`The reply failed the check twice: ${result.attempts[1].errors[0]}`);
    }
    $("json").textContent = JSON.stringify({ comments: result.comments }, null, 2);
    shown.comments.push(...result.comments);
    draw(result.comments, true, id);
    status("");
    offer("Get 3 more");
  } catch (e) {
    if (ctrl.signal.aborted) return;
    const badKey = /api key/i.test(e.message);
    if (badKey) showSettings(true);
    status(e.status === 429 ? "The free limit for this model is used up for now. Wait a minute, or pick the other model in Settings." : e.message, true);
    offer("Try again");
  } finally {
    if (run === ctrl) run = null;
  }
}

// ------------------------------------------------------------ wiring
$("go").onclick = generate;
$("toggle-settings").onclick = () => showSettings($("settings").hidden);

$("settings").onsubmit = async (e) => {
  e.preventDefault();
  await chrome.storage.local.set({ apiKey: $("key").value.trim(), model: $("model").value });
  showSettings(false);
  if (!$("comments").children.length) generate();
};

// A toolbar click while the panel is open: start, unless this video is done.
chrome.runtime.onMessage.addListener(async (m) => {
  if (m.type === "clicked" && m.tabId === tabId && (await currentVideoId()) !== shown.id) generate();
});

// The tab moved on to another video: stop, and wait for a click.
chrome.tabs.onUpdated.addListener((id, _info, tab) => {
  if (id !== tabId) return;
  const video = videoIdFromUrl(tab.url);
  if (!video || video === shown.id || !shown.id) return;
  run?.abort();
  run = null;
  shown = { id: null, comments: [] };
  $("title").textContent = "Timestamp Jokes";
  $("comments").replaceChildren();
  $("raw").hidden = true;
  status("You're on a new video.");
  offer("Get 3 comments");
});

const s = await settings();
$("key").value = s.apiKey;
for (const [id, m] of Object.entries(MODELS)) $("model").add(new Option(m.label, id, false, id === s.model));
generate();
