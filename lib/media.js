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

const VIDEO_LADDER = [
  { q: 45, fps: 12 },
  { q: 35, fps: 10 },
  { q: 25, fps: 8 },
  { q: 15, fps: 8 },
];

export async function mediaToSticker(
  inputBuffer,
  {
    isVideo = false,
    duration = CONFIG.MAX_VIDEO_SECONDS,
    contain = false,
  } = {},
) {
  await ensureTempDir();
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

      for (const { q, fps } of VIDEO_LADDER) {
        await execFileAsync("ffmpeg", [
          "-y",
          "-i",
          inFile,
          "-t",
          String(safeDur),
          "-vf",
          `${scaleFilter},fps=${fps}`,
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
    } else {
      await execFileAsync("ffmpeg", [
        "-y",
        "-i",
        inFile,
        "-vf",
        scaleFilter,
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

// Audio untuk stiker bersuara: Ogg Opus mono 32 kbps, dibuat 2 tahap
// (video -> opus stereo 64k -> opus mono 32k) karena encode 1 tahap
// bisa membuat WhatsApp menolak memutar suaranya.
// Mengembalikan { buffer, seconds }.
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
