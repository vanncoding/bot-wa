import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import webp from "node-webpmux";
import { CONFIG } from "../config.js";

const execFileAsync = promisify(execFile);

export async function ensureTempDir() {
  await fs.mkdir(CONFIG.TEMP_DIR, { recursive: true });
}

export function tempPath(ext) {
  const id = crypto.randomBytes(6).toString("hex");
  return path.join(CONFIG.TEMP_DIR, `${Date.now()}-${id}.${ext}`);
}

export async function cleanupFiles(...files) {
  await Promise.all(
    files.filter(Boolean).map((f) => fs.unlink(f).catch(() => {})),
  );
}

export async function addStickerExif(
  webpBuffer,
  packname = CONFIG.PACKNAME,
  author = CONFIG.AUTHOR,
) {
  const img = new webp.Image();
  await img.load(webpBuffer);

  const json = {
    "sticker-pack-id": "com.termuxbot.sticker",
    "sticker-pack-name": packname,
    "sticker-pack-publisher": author,
    emojis: ["🎵"],
  };

  const exifAttr = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57,
    0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00,
  ]);
  const jsonBuffer = Buffer.from(JSON.stringify(json), "utf-8");
  const exif = Buffer.concat([exifAttr, jsonBuffer]);
  exif.writeUIntLE(jsonBuffer.length, 14, 4);

  img.exif = exif;
  return await img.save(null);
}

// Target "anggaran frame" supaya webp tetap di bawah MAX_WEBP_BYTES (1MB).
// Angka 70 ini hasil kalibrasi nyata (bukan tebakan): dicoba pakai video
// uji yang sengaja dibuat rumit/detail terus-menerus (lebih berat dari
// kebanyakan video asli), lalu dicek berapa KB hasilnya di tiap kombinasi
// durasi+fps+kualitas. Di q=25, ~70 frame total biasanya masih aman di
// bawah ~900KB bahkan untuk video yang berat, sisa ~100KB jadi margin
// aman ke batas 1MB. Video yang lebih "tenang" (sedikit gerak) hasilnya
// jauh lebih kecil lagi dari target ini.
const STICKER_FRAME_BUDGET = 70;
const STICKER_FPS_MIN = 5;
const STICKER_FPS_MAX = 12;

function pickStickerFps(durationSec) {
  const fps = Math.round(STICKER_FRAME_BUDGET / Math.max(durationSec, 1));
  return Math.min(STICKER_FPS_MAX, Math.max(STICKER_FPS_MIN, fps));
}

// Kualitas dicoba dari yang paling bagus dulu (q besar = lebih jernih,
// tapi lebih besar file-nya), turun kalau masih kelebihan dari 1MB.
const QUALITY_LADDER = [45, 35, 25, 18, 12];

export async function mediaToSticker(
  inputBuffer,
  {
    isVideo = false,
    duration = CONFIG.MAX_VIDEO_SECONDS,
    contain = false,
    extraFilter = "",
  } = {},
) {
  await ensureTempDir();
  const extra = extraFilter ? `,${extraFilter}` : "";
  const inFile = tempPath(isVideo ? "mp4" : "png");
  const outFile = tempPath("webp");

  try {
    await fs.writeFile(inFile, inputBuffer);

    const scaleFilter = contain
      ? "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000"
      : "scale=512:512:force_original_aspect_ratio=increase,crop=512:512";

    let rawWebp;

    if (isVideo) {
      const safeDur = Math.min(
        Math.max(1, Number(duration) || CONFIG.MAX_VIDEO_SECONDS),
        CONFIG.MAX_VIDEO_SECONDS,
      );
      const fps = pickStickerFps(safeDur);

      for (const q of QUALITY_LADDER) {
        await execFileAsync("ffmpeg", [
          "-y",
          "-i",
          inFile,
          "-t",
          String(safeDur),
          "-vf",
          `${scaleFilter},fps=${fps}${extra}`,
          "-c:v",
          "libwebp",
          "-loop",
          "0",
          "-preset",
          "default",
          "-q:v",
          String(q),
          "-compression_level",
          "6",
          "-an",
          "-fps_mode",
          "passthrough",
          outFile,
        ]);
        rawWebp = await fs.readFile(outFile);
        if (rawWebp.length <= CONFIG.MAX_WEBP_BYTES) break;
      }

      // Jalan terakhir: video terlalu detail/kompleks sampai kualitas
      // paling rendah pun masih kelebihan 1MB. Turunkan fps sekali lagi
      // (lebih kasar animasinya) supaya tetap bisa terkirim sebagai stiker.
      if (rawWebp.length > CONFIG.MAX_WEBP_BYTES) {
        const fallbackFps = Math.max(3, Math.round(fps / 2));
        await execFileAsync("ffmpeg", [
          "-y",
          "-i",
          inFile,
          "-t",
          String(safeDur),
          "-vf",
          `${scaleFilter},fps=${fallbackFps}${extra}`,
          "-c:v",
          "libwebp",
          "-loop",
          "0",
          "-preset",
          "default",
          "-q:v",
          String(QUALITY_LADDER[QUALITY_LADDER.length - 1]),
          "-compression_level",
          "6",
          "-an",
          "-fps_mode",
          "passthrough",
          outFile,
        ]);
        rawWebp = await fs.readFile(outFile);
      }
    } else {
      await execFileAsync("ffmpeg", [
        "-y",
        "-i",
        inFile,
        "-vf",
        `${scaleFilter}${extra}`,
        "-c:v",
        "libwebp",
        "-lossless",
        "0",
        "-q:v",
        "75",
        "-preset",
        "picture",
        outFile,
      ]);
      rawWebp = await fs.readFile(outFile);
    }

    return await addStickerExif(rawWebp);
  } finally {
    await cleanupFiles(inFile, outFile);
  }
}

export async function videoToOpus(
  inputBuffer,
  duration = CONFIG.MAX_VIDEO_SECONDS,
) {
  await ensureTempDir();
  const inFile = tempPath("mp4");
  const outFile = tempPath("ogg");

  try {
    await fs.writeFile(inFile, inputBuffer);
    const safeDur = Math.min(
      Math.max(1, Number(duration) || CONFIG.MAX_VIDEO_SECONDS),
      CONFIG.MAX_VIDEO_SECONDS,
    );

    await execFileAsync("ffmpeg", [
      "-y",
      "-i",
      inFile,
      "-t",
      String(safeDur),
      "-vn",
      "-c:a",
      "libopus",
      "-b:a",
      "64k",
      "-ar",
      "48000",
      "-ac",
      "1",
      outFile,
    ]);

    return await fs.readFile(outFile);
  } finally {
    await cleanupFiles(inFile, outFile);
  }
}

async function probeDuration(file) {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "default=nw=1:nk=1",
    file,
  ]);
  return parseFloat(String(stdout).trim()) || 0;
}

export async function videoToStickerOpus(
  inputBuffer,
  duration = CONFIG.MAX_AUDIO_SECONDS,
) {
  await ensureTempDir();
  const inFile = tempPath("mp4");
  const midFile = tempPath("ogg");
  const outFile = tempPath("ogg");

  try {
    await fs.writeFile(inFile, inputBuffer);
    const safeDur = Math.min(
      Math.max(1, Number(duration) || CONFIG.MAX_AUDIO_SECONDS),
      CONFIG.MAX_AUDIO_SECONDS,
    );

    await execFileAsync("ffmpeg", [
      "-y",
      "-i",
      inFile,
      "-t",
      String(safeDur),
      "-vn",
      "-c:a",
      "libopus",
      "-b:a",
      "64k",
      "-ar",
      "48000",
      "-ac",
      "2",
      midFile,
    ]);

    await execFileAsync("ffmpeg", [
      "-y",
      "-i",
      midFile,
      "-c:a",
      "libopus",
      "-b:a",
      "32k",
      "-ar",
      "48000",
      "-ac",
      "1",
      outFile,
    ]);

    const buffer = await fs.readFile(outFile);
    const seconds = Math.max(1, Math.ceil(await probeDuration(outFile)));
    return { buffer, seconds };
  } finally {
    await cleanupFiles(inFile, midFile, outFile);
  }
}

export async function videoToMp3(inputBuffer) {
  await ensureTempDir();
  const inFile = tempPath("mp4");
  const outFile = tempPath("mp3");

  try {
    await fs.writeFile(inFile, inputBuffer);
    await execFileAsync("ffmpeg", [
      "-y",
      "-i",
      inFile,
      "-vn",
      "-c:a",
      "libmp3lame",
      "-q:a",
      "2",
      outFile,
    ]);
    return await fs.readFile(outFile);
  } finally {
    await cleanupFiles(inFile, outFile);
  }
}

export async function webpToPng(inputBuffer) {
  await ensureTempDir();
  const inFile = tempPath("webp");
  const outFile = tempPath("png");

  try {
    await fs.writeFile(inFile, inputBuffer);
    await execFileAsync("ffmpeg", [
      "-y",
      "-i",
      inFile,
      "-frames:v",
      "1",
      outFile,
    ]);
    return await fs.readFile(outFile);
  } finally {
    await cleanupFiles(inFile, outFile);
  }
}
