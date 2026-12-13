const HOSTS = {
  tiktok: ["tiktok.com"],
  ig: ["instagram.com", "instagr.am"],
  threads: ["threads.net", "threads.com"],
  yt: ["youtube.com", "youtu.be"],
  spotify: ["open.spotify.com", "spotify.link"],
  fb: ["facebook.com", "fb.watch", "fb.com"],
  x: ["twitter.com", "x.com"],
  pin: ["pinterest.com", "pin.it"],
  sc: ["soundcloud.com", "snd.sc"],
};

export const PLATFORM_LABEL = {
  tiktok: "TikTok",
  ig: "Instagram",
  threads: "Threads",
  yt: "YouTube",
  spotify: "Spotify",
  fb: "Facebook",
  x: "X (Twitter)",
  pin: "Pinterest",
  sc: "SoundCloud",
};

export function findUrl(text) {
  const hit = String(text || "").match(/https?:\/\/\S+/i);
  return hit ? hit[0].replace(/[)\]>.,]+$/, "") : null;
}

export function detectPlatform(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    for (const [key, list] of Object.entries(HOSTS)) {
      if (list.some((d) => host === d || host.endsWith(`.${d}`))) return key;
    }
  } catch {}
  return null;
}
