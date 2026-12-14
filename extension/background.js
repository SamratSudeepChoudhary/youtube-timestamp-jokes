// The toolbar button is greyed out everywhere except on a YouTube video.
// Clicking it opens the side panel for that tab, which starts straight away.
import { videoIdFromUrl } from "./lib/youtube.js";

chrome.action.disable();
chrome.sidePanel.setOptions({ enabled: false });

const panelPath = (tabId) => `panel.html?tab=${tabId}`;

function sync(tabId, url) {
  // Without access to a site Chrome gives no url: that also means "not YouTube".
  if (videoIdFromUrl(url)) {
    chrome.action.enable(tabId);
    chrome.action.setTitle({ tabId, title: "Get 3 funny timestamped comments" });
    chrome.sidePanel.setOptions({ tabId, path: panelPath(tabId), enabled: true });
  } else {
    chrome.action.disable(tabId);
    chrome.sidePanel.setOptions({ tabId, enabled: false });
  }
}

// YouTube changes video without reloading the page; onUpdated reports that too.
chrome.tabs.onUpdated.addListener((tabId, _info, tab) => sync(tabId, tab.url));

async function syncAll() {
  for (const tab of await chrome.tabs.query({})) sync(tab.id, tab.url);
}
chrome.runtime.onInstalled.addListener(syncAll);
chrome.runtime.onStartup.addListener(syncAll);

chrome.action.onClicked.addListener((tab) => {
  if (!videoIdFromUrl(tab.url)) return;
  // open() must be called inside the click, so nothing is awaited before it.
  chrome.sidePanel.setOptions({ tabId: tab.id, path: panelPath(tab.id), enabled: true });
  chrome.sidePanel.open({ tabId: tab.id });
  // If the panel was already open, this tells it about the click.
  chrome.runtime.sendMessage({ type: "clicked", tabId: tab.id }).catch(() => {});
});
