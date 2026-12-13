import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import { CONFIG } from "../config.js";
import { ensureTempDir, tempPath, cleanupFiles } from "./media.js";
import { detectPlatform } from "./links.js";

const execFileAsync = promisify(execFile);

export const validateUrl = (rawUrl, platform) => detectPlatform(rawUrl) === platform;

const cookieArgs = () =>
  existsSync(CONFIG.COOKIES_FILE) ? ["--cookies", CONFIG.COOKIES_FILE] : [];

export function ytError(err) {
  const raw = `${err?.stderr || ""}\n${err?.message || ""}`;
  if (err?.code === "ENOENT") {
    return "yt-dlp belum terpasang. Jalankan: pip install -U yt-dlp";
  }
  if (err?.killed) return "Proses terlalu lama, coba lagi.";
  if (/unsupported url/i.test(raw)) return "Link tidak didukung.";
  if (/private|login|sign in|cookies|age[- ]restricted|confirm your age/i.test(raw)) {
    return "Konten ini private atau butuh login, jadi tidak bisa diunduh.";
  }
  if (/timed out|timeout|handshake|ECONNRESET|Temporary failure|network/i.test(raw)) {
    return "Koneksi ke situs bermasalah, coba lagi sebentar lagi.";
  }
  if (/larger than max-filesize|max-filesize/i.test(raw)) {
    return `Ukuran file melebihi batas ${CONFIG.MAX_DOWNLOAD_MB}MB.`;
  }
  if (/video unavailable|not available|removed|deleted/i.test(raw)) {
    return "Video tidak tersedia atau sudah dihapus.";
  }
  const line = raw.split("\n").reverse().find((l) => l.includes("ERROR:"));
  const clean = (line || "").replace(/^.*ERROR:\s*/, "").replace(/\[[^\]]+\]\s*/, "").trim();
  return clean ? clean.slice(0, 160) : "Gagal mengunduh.";
}

async function runYtdlp(args, timeout = 180_000) {
  try {
    return await execFileAsync("yt-dlp", [...args, ...cookieArgs()], {
      timeout,
      maxBuffer: 10 * 1024 * 1024,
    });
  } catch (err) {
    throw new Error(ytError(err));
  }
}

export async function downloadVideo(url) {
  await ensureTempDir();
  const outFile = tempPath("mp4");

  try {
    await runYtdlp([
      "--no-playlist",
      "--no-warnings",
      "--max-filesize",
      `${CONFIG.MAX_DOWNLOAD_MB}M`,
      "-f",
      "bestvideo[ext=mp4][height<=720]+bestaudio[ext=m4a]/best[ext=mp4][height<=720]/best[ext=mp4]/best",
      "--merge-output-format",
      "mp4",
      "-o",
      outFile,
      url,
    ], 120_000);

    const stat = await fs.stat(outFile).catch(() => null);
    if (!stat) throw new Error("Video tidak berhasil diunduh.");
    if (stat.size > CONFIG.MAX_DOWNLOAD_MB * 1024 * 1024) {
      throw new Error(`Ukuran video melebihi batas ${CONFIG.MAX_DOWNLOAD_MB}MB.`);
    }
    return await fs.readFile(outFile);
  } finally {
    await cleanupFiles(outFile);
  }
}

export async function downloadAudio(url) {
  await ensureTempDir();
  const basePath = tempPath("audio").replace(/\.audio$/, "");
  const expectedMp3 = `${basePath}.mp3`;

  try {
    await runYtdlp([
      "--no-playlist",
      "--no-warnings",
      "--max-filesize",
      `${CONFIG.MAX_DOWNLOAD_MB}M`,
      "-x",
      "--audio-format",
      "mp3",
      "--audio-quality",
      "0",
      "-o",
      `${basePath}.%(ext)s`,
      url,
    ], 120_000);

    return await fs.readFile(expectedMp3).catch(() => {
      throw new Error("Audio tidak berhasil diunduh.");
    });
  } finally {
    await cleanupFiles(expectedMp3);
  }
}

// Dipakai bersama oleh pencarian judul (.play/.dmp3) dan link langsung
// (.dmp3 dengan link YouTube/YouTube Music). `spec` adalah argumen yang
// dikasih ke yt-dlp: bisa `ytsearch1:judul lagu` atau URL asli.
async function extractAudioWithInfo(spec, labelIfNoTitle) {
  await ensureTempDir();
  const base = tempPath("audio").replace(/\.audio$/, "");
  const mp3 = `${base}.mp3`;
  const info = `${base}.info.json`;

  try {
    await runYtdlp([
      "--no-playlist",
      "--no-warnings",
      "--match-filter",
      `duration<=${CONFIG.MAX_PLAY_MINUTES * 60}`,
      "--max-filesize",
      `${CONFIG.MAX_DOWNLOAD_MB}M`,
      "-x",
      "--audio-format",
      "mp3",
      "--audio-quality",
      "5",
      "--write-info-json",
      "-o",
      `${base}.%(ext)s`,
      spec,
    ], 180_000);

    const buffer = await fs.readFile(mp3).catch(() => null);
    if (!buffer) {
      throw new Error(
        `Lagu tidak ditemukan, atau durasinya lebih dari ${CONFIG.MAX_PLAY_MINUTES} menit.`,
      );
    }

    let meta = {};
    try {
      meta = JSON.parse(await fs.readFile(info, "utf8"));
    } catch {}

    return {
      buffer,
      title: meta.title || labelIfNoTitle,
      uploader: meta.artist || meta.uploader || meta.channel || "-",
      duration: meta.duration || 0,
    };
  } finally {
    await cleanupFiles(mp3, info);
  }
}

export const searchAndDownloadAudio = (query) =>
  extractAudioWithInfo(`ytsearch1:${query}`, query);

export const downloadAudioWithInfo = (url) => extractAudioWithInfo(url, url);

export async function searchYouTube(query, count = 5) {
  const { stdout } = await runYtdlp([
    "--no-warnings",
    "--flat-playlist",
    "--print",
    "%(title)s\t%(uploader)s\t%(duration_string)s\t%(id)s",
    `ytsearch${count}:${query}`,
  ], 60_000);
  return String(stdout)
    .split("\n")
    .map((line) => line.split("\t"))
    .filter((p) => p.length >= 4 && p[3])
    .map(([title, uploader, duration, id]) => ({ title, uploader, duration, id }));
}
