import os from "node:os";
import { CONFIG } from "../config.js";
import { digits, state } from "./access.js";
import { tempUsage, formatBytes, formatUptime } from "./system.js";

const cfg = {
  NOTIFY_OWNER: true,
  WARN_RAM_FREE_PERCENT: 5,
  WARN_TEMP_MB: 200,
  WARN_RSS_MB: 500,
  HEARTBEAT_URL: "",
  HEARTBEAT_MIN: 5,
  PROFILE_STATUS: false,
  PROFILE_STATUS_ON: "🟢 Bot aktif • ketik .menu",
  PROFILE_STATUS_OFF: "🔴 Bot sedang offline",
  ...CONFIG,
};

let sock = null;
let firstOpen = true;
let lastDownAt = null;
const lastSent = new Map();

export const setSock = (s) => {
  sock = s;
};

export const getSock = () => sock;

function ownerJids() {
  return (cfg.OWNER || [])
    .map(digits)
    .filter((d) => d.length >= 8)
    .map((d) => `${d}@s.whatsapp.net`);
}

export async function notifyOwner(text) {
  if (!cfg.NOTIFY_OWNER || !sock) return;
  for (const jid of ownerJids()) {
    try {
      await sock.sendMessage(jid, { text });
    } catch (err) {
      console.log("[notify] gagal kirim ke owner:", err.message);
    }
  }
}

function throttled(key, ms) {
  const now = Date.now();
  if (now - (lastSent.get(key) || 0) < ms) return true;
  lastSent.set(key, now);
  return false;
}

export function markDown() {
  if (!lastDownAt) lastDownAt = Date.now();
}

export async function markOpen() {
  const downMs = lastDownAt ? Date.now() - lastDownAt : 0;
  const wasFirst = firstOpen;
  firstOpen = false;
  lastDownAt = null;

  if (cfg.PROFILE_STATUS && sock) {
    await sock.updateProfileStatus(cfg.PROFILE_STATUS_ON).catch(() => {});
  }

  if (!wasFirst && downMs < 60_000) return;

  const lines = [
    wasFirst ? `🟢 *${CONFIG.BOT_NAME} aktif*` : "🟢 *Bot tersambung kembali*",
    wasFirst ? null : `⏱ Sempat terputus ±${Math.max(1, Math.round(downMs / 60_000))} menit`,
    `🕒 ${new Date().toLocaleString("id-ID", { timeZone: CONFIG.TIMEZONE })}`,
    `🔐 Mode: ${state.mode}${state.maintenance?.on ? " (perbaikan aktif)" : ""}`,
    `🧠 RAM bot: ${formatBytes(process.memoryUsage().rss)}`,
  ].filter(Boolean);
  await notifyOwner(lines.join("\n"));
}

export function reportError(kind, err) {
  console.error(`[${kind}]`, err);
  const message = String(err?.message || err).slice(0, 300);
  if (throttled(`err:${kind}:${message.slice(0, 60)}`, 60 * 60_000)) return;
  notifyOwner(`⚠️ *Error (${kind})*\n${message}`).catch(() => {});
}

export function installProcessHooks() {
  process.on("uncaughtException", (err) => reportError("uncaughtException", err));
  process.on("unhandledRejection", (err) => reportError("unhandledRejection", err));

  let stopping = false;
  const stop = async (signal, code) => {
    if (stopping) return;
    stopping = true;
    try {
      await Promise.race([
        (async () => {
          await notifyOwner(`🔴 *Bot dimatikan* (${signal})\n⏱ Sempat aktif ${formatUptime(process.uptime())}`);
          if (cfg.PROFILE_STATUS && sock) {
            await sock.updateProfileStatus(cfg.PROFILE_STATUS_OFF).catch(() => {});
          }
        })(),
        new Promise((resolve) => setTimeout(resolve, 4000)),
      ]);
    } finally {
      process.exit(code);
    }
  };
  process.on("SIGINT", () => stop("Ctrl+C", 130));
  process.on("SIGTERM", () => stop("SIGTERM", 143));
}

async function checkResources() {
  const warns = [];
  try {
    const freePct = (os.freemem() / os.totalmem()) * 100;
    if (freePct < cfg.WARN_RAM_FREE_PERCENT) {
      warns.push(`RAM HP tersisa ${freePct.toFixed(1)}%`);
    }
  } catch {}
  const rss = process.memoryUsage().rss;
  if (rss > cfg.WARN_RSS_MB * 1024 * 1024) {
    warns.push(`RAM bot ${formatBytes(rss)}`);
  }
  const temp = await tempUsage();
  if (temp.size > cfg.WARN_TEMP_MB * 1024 * 1024) {
    warns.push(`Folder temp ${formatBytes(temp.size)} (${temp.count} file)`);
  }
  if (warns.length && !throttled("resource", 60 * 60_000)) {
    await notifyOwner(`⚠️ *Peringatan sumber daya*\n${warns.map((w) => `• ${w}`).join("\n")}\n\nKetik .clean untuk membersihkan temp.`);
  }
}

export function startMonitors() {
  setInterval(() => checkResources().catch(() => {}), 5 * 60_000).unref();

  if (cfg.HEARTBEAT_URL) {
    const ping = () =>
      fetch(cfg.HEARTBEAT_URL, { signal: AbortSignal.timeout(10_000) }).catch(() => {});
    ping();
    setInterval(ping, cfg.HEARTBEAT_MIN * 60_000).unref();
  }
}
