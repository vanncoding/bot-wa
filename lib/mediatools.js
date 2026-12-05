import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import { ensureTempDir, tempPath, cleanupFiles } from "./media.js";

const execFileAsync = promisify(execFile);

async function ffmpeg(args, timeout = 180_000) {
  try {
    await execFileAsync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...args], { timeout });
  } catch (err) {
    if (err.code === "ENOENT") throw new Error("ffmpeg belum terpasang. Jalankan: pkg install ffmpeg");
    throw new Error("Gagal memproses file (format tidak didukung atau file rusak).");
  }
}

async function convert(buffer, outExt, build) {
  await ensureTempDir();
  const input = tempPath("in");
  const output = tempPath(outExt);
  try {
    await fs.writeFile(input, buffer);
    await ffmpeg(build(input, output));
    return await fs.readFile(output);
  } finally {
    await cleanupFiles(input, output);
  }
}

export const toVoiceNote = (buffer) =>
  convert(buffer, "ogg", (i, o) => ["-i", i, "-t", "300", "-vn", "-c:a", "libopus", "-b:a", "32k", "-ar", "48000", "-ac", "1", o]);

const RESAMPLE = (rate) => `aresample=48000,asetrate=${rate},aresample=48000`;

export const AUDIO_EFFECTS = {
  bass: { filter: "bass=g=15,volume=0.8", desc: "bass lebih tebal" },
  nightcore: { filter: RESAMPLE(60000), desc: "lebih cepat dan tinggi" },
  deep: { filter: RESAMPLE(38400), desc: "suara berat" },
  chipmunk: { filter: RESAMPLE(67200), desc: "suara cempreng" },
  slow: { filter: "atempo=0.75", desc: "diperlambat" },
  fast: { filter: "atempo=1.5", desc: "dipercepat" },
  echo: { filter: "aecho=0.8:0.88:60:0.4", desc: "efek gema" },
  reverse: { filter: "areverse", desc: "diputar terbalik" },
};

export function audioEffect(buffer, effect) {
  const fx = AUDIO_EFFECTS[effect];
  if (!fx) throw new Error("Efek tidak dikenal.");
  return convert(buffer, "mp3", (i, o) => ["-i", i, "-t", "300", "-vn", "-af", fx.filter, "-c:a", "libmp3lame", "-q:a", "4", o]);
}

export const toGifVideo = (buffer) =>
  convert(buffer, "mp4", (i, o) => [
    "-i", i, "-t", "15", "-an",
    "-vf", "scale='min(480,iw)':-2,fps=15",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "veryfast", "-crf", "28",
    "-movflags", "+faststart", o,
  ]);

const VIDEO_LEVELS = {
  rendah: { crf: "34", width: 480 },
  sedang: { crf: "30", width: 640 },
  tinggi: { crf: "26", width: 854 },
};

export const COMPRESS_LEVELS = Object.keys(VIDEO_LEVELS);

export function compressVideo(buffer, level = "sedang") {
  const lv = VIDEO_LEVELS[level] || VIDEO_LEVELS.sedang;
  return convert(buffer, "mp4", (i, o) => [
    "-i", i,
    "-vf", `scale='min(${lv.width},iw)':-2`,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", lv.crf, "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", o,
  ]);
}

const IMAGE_QUALITY = { rendah: "18", sedang: "10", tinggi: "4" };

export function compressImage(buffer, level = "sedang") {
  const width = level === "rendah" ? 800 : level === "tinggi" ? 2000 : 1280;
  return convert(buffer, "jpg", (i, o) => [
    "-i", i, "-frames:v", "1", "-vf", `scale='min(${width},iw)':-2`, "-q:v", IMAGE_QUALITY[level] || "10", o,
  ]);
}

export function trimMedia(buffer, start, end, kind) {
  if (kind === "audio") {
    return convert(buffer, "mp3", (i, o) => ["-i", i, "-ss", String(start), "-to", String(end), "-vn", "-c:a", "libmp3lame", "-q:a", "4", o]);
  }
  return convert(buffer, "mp4", (i, o) => [
    "-i", i, "-ss", String(start), "-to", String(end),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-movflags", "+faststart", o,
  ]);
}

export const ROTATE_MODES = {
  "90": "transpose=1",
  "180": "transpose=1,transpose=1",
  "270": "transpose=2",
  h: "hflip",
  v: "vflip",
};

export function rotateMedia(buffer, mode, isVideo) {
  const vf = ROTATE_MODES[mode];
  if (!vf) throw new Error("Mode tidak dikenal.");
  if (isVideo) {
    return convert(buffer, "mp4", (i, o) => [
      "-i", i, "-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p",
      "-c:a", "copy", "-movflags", "+faststart", o,
    ]);
  }
  return convert(buffer, "jpg", (i, o) => ["-i", i, "-frames:v", "1", "-vf", vf, "-q:v", "2", o]);
}

export const IMAGE_FILTERS = {
  bw: { filter: "hue=s=0", desc: "hitam putih" },
  sepia: { filter: "colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131", desc: "warna cokelat jadul" },
  blur: { filter: "gblur=sigma=6", desc: "buram" },
  invert: { filter: "negate", desc: "warna dibalik" },
  vintage: { filter: "curves=vintage", desc: "gaya vintage" },
  tajam: { filter: "unsharp=5:5:1.5", desc: "lebih tajam" },
  cerah: { filter: "eq=brightness=0.08:contrast=1.1:saturation=1.3", desc: "lebih cerah dan hidup" },
};

export function imageFilter(buffer, name) {
  const f = IMAGE_FILTERS[name];
  if (!f) throw new Error("Filter tidak dikenal.");
  return convert(buffer, "jpg", (i, o) => ["-i", i, "-frames:v", "1", "-vf", f.filter, "-q:v", "2", o]);
}

export const toJpeg = (buffer) =>
  convert(buffer, "jpg", (i, o) => ["-i", i, "-frames:v", "1", "-vf", "scale='min(2000,iw)':-2", "-q:v", "3", o]);
