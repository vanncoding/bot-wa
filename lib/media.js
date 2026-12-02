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

    const args = ["-y", "-i", inFile];
    if (isVideo) {
      const safeDur = Math.min(
        Math.max(1, Number(duration) || CONFIG.MAX_VIDEO_SECONDS),
        CONFIG.MAX_VIDEO_SECONDS,
      );
      args.push(
        "-t",
        String(safeDur),
        "-vf",
        `${scaleFilter},fps=12`,
        "-c:v",
        "libwebp",
        "-loop",
        "0",
        "-preset",
        "default",
        "-q:v",
        "45",
        "-compression_level",
        "6",
        "-an",
        "-fps_mode",
        "passthrough",
        outFile,
      );
    } else {
      args.push(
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
      );
    }

    await execFileAsync("ffmpeg", args);
    const rawWebp = await fs.readFile(outFile);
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
