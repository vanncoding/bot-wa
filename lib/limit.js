import fs from "node:fs";
import path from "node:path";
import { CONFIG } from "../config.js";
import { isAdmin, userKey } from "./access.js";
import { jsonStore } from "./db.js";

const settings = jsonStore("settings", { dailyLimit: null });

export const getDailyLimit = () => settings.data.dailyLimit ?? CONFIG.DAILY_LIMIT;

export function setDailyLimit(n) {
  settings.data.dailyLimit = n;
  settings.save();
}

const FILE = path.join("data", "usage.json");

function today() {
  try {
    return new Intl.DateTimeFormat("sv-SE", { timeZone: CONFIG.TIMEZONE }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function load() {
  try {
    const data = JSON.parse(fs.readFileSync(FILE, "utf8"));
    if (data.date === today()) return data;
  } catch {}
  return { date: today(), counts: {} };
}

let data = load();

function save() {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(data));
}

function roll() {
  if (data.date !== today()) {
    data = { date: today(), counts: {} };
    save();
  }
}

export function resetUsage(key = null) {
  roll();
  if (key) delete data.counts[key];
  else data.counts = {};
  save();
}

export function checkQuota(msg) {
  const limit = getDailyLimit();
  if (!limit || limit <= 0 || isAdmin(msg)) {
    return { ok: true, unlimited: true, left: Infinity, limit };
  }
  roll();
  const used = data.counts[userKey(msg)] || 0;
  return { ok: used < limit, unlimited: false, left: Math.max(0, limit - used), limit };
}

export function useQuota(msg) {
  const limit = getDailyLimit();
  if (!limit || limit <= 0 || isAdmin(msg)) return;
  roll();
  const key = userKey(msg);
  data.counts[key] = (data.counts[key] || 0) + 1;
  save();
}
