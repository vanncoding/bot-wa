import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import { CONFIG } from "../config.js";
import { ensureTempDir, tempPath, cleanupFiles } from "./media.js";

const execFileAsync = promisify(execFile);

const ALLOWED_DOMAINS = {
  tiktok: ["tiktok.com", "vm.tiktok.com", "vt.tiktok.com", "m.tiktok.com"],
  ig: ["instagram.com", "instagr.am"],
  yt: ["youtube.com", "youtu.be", "m.youtube.com", "music.youtube.com"],
};

export function validateUrl(rawUrl, platform) {
  try {
    const parsed = new URL(rawUrl);
    if (!["http:", "https:"].includes(parsed.protocol)) return false;
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
    return ALLOWED_DOMAINS[platform].some(
      (domain) => host === domain || host.endsWith(`.${domain}`),
    );
  } catch {
    return false;
  }
}

export async function downloadVideo(url) {
  await ensureTempDir();
  const outFile = tempPath("mp4");

  try {
    await execFileAsync(
      "yt-dlp",
      [
        "--no-playlist",
        "--max-filesize",
        `${CONFIG.MAX_DOWNLOAD_MB}M`,
        "-f",
        "bestvideo[ext=mp4][height<=720]+bestaudio[ext=m4a]/best[ext=mp4][height<=720]/best[ext=mp4]/best",
        "--merge-output-format",
        "mp4",
        "-o",
        outFile,
        url,
      ],
      { timeout: 120_000 },
    );

    const stat = await fs.stat(outFile);
    if (stat.size > CONFIG.MAX_DOWNLOAD_MB * 1024 * 1024) {
      throw new Error(
        `Ukuran video melebihi batas ${CONFIG.MAX_DOWNLOAD_MB}MB.`,
      );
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
    await execFileAsync(
      "yt-dlp",
      [
        "--no-playlist",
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
      ],
      { timeout: 120_000 },
    );

    return await fs.readFile(expectedMp3);
  } finally {
    await cleanupFiles(expectedMp3);
  }
}
