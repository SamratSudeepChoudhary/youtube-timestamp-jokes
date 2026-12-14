// Which pages the extension works on.

/** The video id of a YouTube watch or Shorts page, or null for any other page. */
export function videoIdFromUrl(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:" || u.hostname !== "www.youtube.com") return null;
  const id = u.pathname === "/watch" ? u.searchParams.get("v") : u.pathname.match(/^\/shorts\/([^/]+)/)?.[1];
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

export const watchUrl = (id) => `https://www.youtube.com/watch?v=${id}`;

// The two functions below run inside the YouTube page (world: MAIN), where
// the player object lives. They must not use anything from outside.

export function readPlayer(id) {
  for (const el of [document.getElementById("movie_player"), document.getElementById("shorts-player")]) {
    const r = el?.getPlayerResponse?.();
    const d = r?.videoDetails;
    if (d?.videoId !== id) continue;         // YouTube keeps old players around
    return {
      title: d.title,
      seconds: Number(d.lengthSeconds) || 0,
      isLive: !!d.isLive,
      isHidden: !!d.isPrivate || !!r.microformat?.playerMicroformatRenderer?.isUnlisted,
    };
  }
  return null;
}

export function seekPlayer(id, seconds) {
  for (const el of [document.getElementById("movie_player"), document.getElementById("shorts-player")]) {
    if (el?.getPlayerResponse?.()?.videoDetails?.videoId === id) { el.seekTo(seconds, true); el.playVideo?.(); return; }
  }
}
