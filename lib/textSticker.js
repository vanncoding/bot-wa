import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync, readdirSync } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { CONFIG } from "../config.js";
import {
  ensureTempDir,
  tempPath,
  cleanupFiles,
  mediaToSticker,
  addStickerExif,
} from "./media.js";
import { fitText } from "./textfit.js";

const execFileAsync = promisify(execFile);

const FONT_DIRS = [
  "/system/fonts",
  "/system/font",
  "/data/data/com.termux/files/usr/share/fonts",
  "/usr/share/fonts/truetype/dejavu",
  "/usr/share/fonts/truetype/liberation",
];
const SAFE_NAME = /^[A-Za-z0-9_\-.]+\.(ttf|otf)$/;
const SKIP_NAME =
  /emoji|symbol|cjk|arab|hebr|thai|deva|beng|tamil|telu|kann|mala|gujr|guru|sinh|khmr|laoo|mymr|ethi|armn|geor|mono|serif|italic|condensed|light|thin|medium|semi/i;
const fontCache = {};

export function findFont(bold = false) {
  const key = bold ? "bold" : "regular";
  if (fontCache[key]) return fontCache[key];

  if (existsSync(CONFIG.FONT_FILE)) {
    fontCache[key] = path.resolve(CONFIG.FONT_FILE);
    return fontCache[key];
  }

  const found = [];
  for (const dir of FONT_DIRS) {
    try {
      for (const name of readdirSync(dir)) {
        if (SAFE_NAME.test(name)) found.push(path.join(dir, name));
      }
    } catch {}
  }
  const good = found.filter((f) => !SKIP_NAME.test(path.basename(f)));
  const prefer = bold
    ? [/roboto.*bold/i, /droidsans.*bold/i, /bold|black/i]
    : [/roboto-?regular/i, /robotostatic-?regular/i, /droidsans\.ttf/i, /regular/i, /roboto/i, /sans/i];

  let chosen = null;
  for (const re of prefer) {
    chosen = good.find((f) => re.test(path.basename(f)));
    if (chosen) break;
  }
  chosen = chosen || good[0] || found[0] || null;
  if (!chosen) {
    throw new Error("Font tidak ditemukan. Taruh file font .ttf di assets/font.ttf");
  }
  fontCache[key] = chosen;
  return chosen;
}

const absolute = (file) => path.resolve(file);

export async function bratSticker(text, { white = false } = {}) {
  const font = findFont(false);
  const content = text.toLowerCase().slice(0, 200);
  const { lines, size } = fitText(content, {
    boxW: 464,
    boxH: 464,
    sizes: [132, 112, 96, 82, 70, 60, 52, 44, 38, 32, 27],
    charW: 0.5,
    lineH: 1.12,
  });

  await ensureTempDir();
  const txt = tempPath("txt");
  const out = tempPath("webp");
  try {
    await fs.writeFile(txt, lines.join("\n"));
    const bg = white ? "white" : "0x8ACF00";
    const vf =
      `drawtext=fontfile=${font}:textfile=${absolute(txt)}:expansion=none` +
      `:fontsize=${size}:fontcolor=black:x=28:y=24:line_spacing=${Math.round(size * 0.12)},` +
      "gblur=sigma=1.3";
    await execFileAsync("ffmpeg", [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `color=c=${bg}:s=512x512:d=1`,
      "-frames:v",
      "1",
      "-vf",
      vf,
      "-c:v",
      "libwebp",
      "-lossless",
      "0",
      "-q:v",
      "80",
      out,
    ]);
    return await addStickerExif(await fs.readFile(out));
  } finally {
    await cleanupFiles(txt, out);
  }
}

export async function memeSticker(buffer, { isVideo, top, bottom, duration }) {
  const font = findFont(true);
  await ensureTempDir();
  const files = [];
  const filters = [];

  async function block(text, position) {
    const { lines, size } = fitText(text.toUpperCase().slice(0, 120), {
      boxW: 470,
      boxH: 170,
      sizes: [60, 52, 46, 40, 34, 28, 24, 20],
      charW: 0.62,
      lineH: 1.15,
    });
    const step = Math.round(size * 1.15);
    const border = Math.max(2, Math.round(size / 14));
    for (let i = 0; i < lines.length; i++) {
      const file = tempPath("txt");
      files.push(file);
      await fs.writeFile(file, lines[i]);
      const y = position === "top" ? 14 + i * step : `h-${14 + (lines.length - i) * step}`;
      filters.push(
        `drawtext=fontfile=${font}:textfile=${absolute(file)}:expansion=none` +
          `:fontsize=${size}:fontcolor=white:borderw=${border}:bordercolor=black` +
          `:x=(w-text_w)/2:y=${y}`,
      );
    }
  }

  try {
    if (top) await block(top, "top");
    if (bottom) await block(bottom, "bottom");
    return await mediaToSticker(buffer, {
      isVideo,
      duration,
      extraFilter: filters.join(","),
    });
  } finally {
    await cleanupFiles(...files);
  }
}
