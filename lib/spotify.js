import { getJSON, getText } from "./netfetch.js";

/*
 * Spotify tidak bisa diunduh langsung (lagu di sana terenkripsi/DRM, dan
 * yt-dlp memang sengaja tidak mendukungnya). Yang bisa dilakukan secara sah
 * cuma MEMBACA metadata publik (judul + nama artis) dari link Spotify-nya,
 * lalu mencarikan lagu yang sama persis di YouTube untuk diunduh audionya.
 * Jadi hasilnya bukan file asli dari Spotify, tapi versi yang paling cocok
 * yang ditemukan di YouTube.
 */

function cleanTitleTag(raw) {
  return raw
    .replace(/\s*\|\s*Spotify\s*$/i, "")
    .replace(/\s*-\s*song and lyrics by.*$/i, "")
    .replace(/\s*-\s*song by.*$/i, "")
    .trim();
}

export async function spotifyTrackQuery(url) {
  let title = null;
  let artist = null;

  try {
    const data = await getJSON(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`);
    if (data?.title) title = String(data.title).trim();
    if (data?.author_name) artist = String(data.author_name).trim();
  } catch {
    // lanjut ke fallback di bawah
  }

  if (!title || !artist) {
    try {
      const html = await getText(url, { timeout: 10_000 });
      const titleTag = html.match(/<title>([^<]+)<\/title>/i)?.[1];
      if (titleTag) {
        if (!title) title = cleanTitleTag(titleTag);
        if (!artist) {
          const byMatch = titleTag.match(/by\s+([^|]+?)\s*\|\s*Spotify/i);
          if (byMatch) artist = byMatch[1].trim();
        }
      }
    } catch {
      // kalau fallback ini juga gagal, kerja dengan apa yang sudah ada
    }
  }

  if (!title) {
    throw new Error(
      "Tidak bisa membaca info lagu dari link Spotify ini. Pastikan link-nya benar dan bisa dibuka publik (bukan playlist/album privat).",
    );
  }
  return [title, artist].filter(Boolean).join(" ");
}
