import { jsonStore } from "./db.js";

const db = jsonStore("reminders", { seq: 0, list: [] });

const UNITS = {
  s: 1,
  dtk: 1,
  detik: 1,
  m: 60,
  mnt: 60,
  menit: 60,
  h: 3600,
  j: 3600,
  jam: 3600,
  d: 86400,
  hr: 86400,
  hari: 86400,
};

export function parseDuration(input) {
  const src = String(input || "").toLowerCase().replace(/\s+/g, "");
  if (!src) return null;
  const re = /(\d+(?:\.\d+)?)([a-z]+)/g;
  let total = 0;
  let consumed = 0;
  for (const hit of src.matchAll(re)) {
    const unit = UNITS[hit[2]];
    if (!unit) return null;
    total += parseFloat(hit[1]) * unit;
    consumed += hit[0].length;
  }
  if (consumed !== src.length || total <= 0) return null;
  return Math.round(total * 1000);
}

export function formatDurationId(ms) {
  let s = Math.round(ms / 1000);
  const parts = [];
  for (const [label, size] of [["hari", 86400], ["jam", 3600], ["menit", 60], ["detik", 1]]) {
    if (s >= size) {
      parts.push(`${Math.floor(s / size)} ${label}`);
      s %= size;
    }
  }
  return parts.slice(0, 3).join(" ") || "0 detik";
}

export function addReminder({ jid, userKey, userJid, text, delayMs }) {
  const item = { id: ++db.data.seq, jid, userKey, userJid, text, at: Date.now() + delayMs };
  db.data.list.push(item);
  db.save();
  return item;
}

export const listReminders = (userKey) => db.data.list.filter((r) => r.userKey === userKey);

export function removeReminder(userKey, id) {
  const before = db.data.list.length;
  db.data.list = db.data.list.filter((r) => !(r.userKey === userKey && r.id === id));
  db.save();
  return before !== db.data.list.length;
}

export function dueReminders(now = Date.now()) {
  const due = db.data.list.filter((r) => r.at <= now);
  if (due.length) {
    db.data.list = db.data.list.filter((r) => r.at > now);
    db.save();
  }
  return due;
}

export function startReminderLoop(getSock) {
  const timer = setInterval(async () => {
    const sock = getSock();
    if (!sock) return;
    for (const r of dueReminders()) {
      try {
        await sock.sendMessage(r.jid, {
          text: `⏰ *Pengingat*\n${r.text}`,
          mentions: r.jid.endsWith("@g.us") && r.userJid ? [r.userJid] : [],
        });
      } catch (err) {
        console.log("[reminder] gagal kirim:", err.message);
      }
    }
  }, 15_000);
  timer.unref();
}
