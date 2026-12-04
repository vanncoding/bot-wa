import os from "node:os";
import fs from "node:fs/promises";
import path from "node:path";
import { CONFIG } from "../config.js";
import { state } from "./access.js";

export function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

export function formatUptime(sec) {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const parts = [];
  if (d) parts.push(`${d} hari`);
  if (h) parts.push(`${h} jam`);
  parts.push(`${m} menit`);
  return parts.join(" ");
}

async function tempFiles() {
  try {
    const names = await fs.readdir(CONFIG.TEMP_DIR);
    const files = [];
    for (const name of names) {
      const full = path.join(CONFIG.TEMP_DIR, name);
      const st = await fs.stat(full).catch(() => null);
      if (st?.isFile()) files.push({ full, size: st.size, mtime: st.mtimeMs });
    }
    return files;
  } catch {
    return [];
  }
}

export async function cleanTemp(maxAgeMs = CONFIG.TEMP_MAX_AGE_MIN * 60_000) {
  const now = Date.now();
  let removed = 0;
  let freed = 0;
  for (const f of await tempFiles()) {
    if (now - f.mtime >= maxAgeMs) {
      await fs.unlink(f.full).catch(() => {});
      removed++;
      freed += f.size;
    }
  }
  return { removed, freed };
}

export function startCleaner() {
  const timer = setInterval(
    () => cleanTemp().catch(() => {}),
    CONFIG.CLEAN_INTERVAL_MIN * 60_000,
  );
  timer.unref();
}

export async function tempUsage() {
  const files = await tempFiles();
  return { size: files.reduce((sum, f) => sum + f.size, 0), count: files.length };
}

export async function statusText({ queueLength }) {
  const files = await tempFiles();
  const tempSize = files.reduce((sum, f) => sum + f.size, 0);
  let ramPhone = "-";
  try {
    const total = os.totalmem();
    const used = total - os.freemem();
    ramPhone = `${formatBytes(used)} / ${formatBytes(total)}`;
  } catch {}

  return [
    "📊 *STATUS BOT*",
    "",
    `⏱ Aktif: ${formatUptime(process.uptime())}`,
    `🧠 RAM bot: ${formatBytes(process.memoryUsage().rss)}`,
    `📱 RAM HP terpakai: ${ramPhone}`,
    `🗂 Folder temp: ${formatBytes(tempSize)} (${files.length} file)`,
    `⏳ Antrean: ${queueLength} proses`,
    "",
    `🔐 Mode: ${state.mode}`,
    `👤 Akses: ${state.users.length} orang, ${state.groups.length} grup`,
    `👑 Admin: ${state.admins.length}`,
    `🚫 Diblokir: ${state.banned.length}`,
    `🛠 Mode perbaikan: ${state.maintenance?.on ? "ya" : "tidak"}`,
    `🗑 Tampilkan pesan dihapus: ${state.antideleteAll ? "semua chat" : `${state.antidelete.length} chat`}`,
    `👁 Tampilkan sekali-lihat: ${state.antiviewonceAll ? "semua chat" : `${state.antiviewonce.length} chat`}`,
    `🟢 Node ${process.version}`,
  ].join("\n");
}
