import fs from "node:fs";
import path from "node:path";
import { CONFIG } from "../config.js";

const FILE = path.join("data", "access.json");

function load() {
  const base = {
    mode: CONFIG.DEFAULT_MODE || "private",
    users: [],
    groups: [],
    admins: [],
    banned: [],
    antidelete: [],
    antideleteAll: false,
    antiviewonce: [],
    antiviewonceAll: false,
    maintenance: { on: false, text: "" },
  };
  try {
    return { ...base, ...JSON.parse(fs.readFileSync(FILE, "utf8")) };
  } catch {
    return base;
  }
}

export const state = load();

function save() {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(state, null, 2));
}

export const digits = (jid) =>
  String(jid || "")
    .split("@")[0]
    .split(":")[0]
    .replace(/\D/g, "");

const isGroup = (jid) => String(jid || "").endsWith("@g.us");

export function senderIds(msg) {
  const k = msg.key || {};
  const raw = [k.participant, k.participantAlt, k.participantPn, k.senderPn, k.remoteJidAlt];
  if (!isGroup(k.remoteJid)) raw.push(k.remoteJid);
  return [...new Set(raw.map(digits).filter(Boolean))];
}

export const userKey = (msg) =>
  senderIds(msg)[0] || String(msg.key?.remoteJid || "unknown");

const ownerList = () => (CONFIG.OWNER || []).map(digits).filter(Boolean);

export const isOwnerId = (id) => ownerList().includes(id);

export function isOwner(msg) {
  if (msg.key?.fromMe) return true;
  return senderIds(msg).some(isOwnerId);
}

export function isAdmin(msg) {
  if (isOwner(msg)) return true;
  return senderIds(msg).some((id) => state.admins.includes(id));
}

export function isBanned(msg) {
  if (isOwner(msg)) return false;
  return senderIds(msg).some((id) => state.banned.includes(id));
}

export function hasAccess(msg) {
  if (isOwner(msg)) return true;
  if (isBanned(msg)) return false;
  if (isAdmin(msg)) return true;
  if (state.mode === "public") return true;
  if (isGroup(msg.key?.remoteJid) && state.groups.includes(msg.key.remoteJid)) {
    return true;
  }
  return senderIds(msg).some((id) => state.users.includes(id));
}

function typedNumber(raw) {
  let d = String(raw).replace(/\D/g, "");
  if (d.startsWith("0")) d = "62" + d.slice(1);
  return d.length >= 8 ? d : "";
}

export function extractTargets(msg, args) {
  const m = msg.message || {};
  const ctx =
    m.extendedTextMessage?.contextInfo ||
    m.imageMessage?.contextInfo ||
    m.videoMessage?.contextInfo ||
    m.contactMessage?.contextInfo ||
    m.contactsArrayMessage?.contextInfo;
  const quoted = ctx?.quotedMessage;

  const cards = [
    m.contactMessage,
    ...(m.contactsArrayMessage?.contacts || []),
    quoted?.contactMessage,
    ...(quoted?.contactsArrayMessage?.contacts || []),
  ].filter(Boolean);

  const fromCards = new Set();
  for (const c of cards) {
    for (const hit of String(c.vcard || "").matchAll(/waid=(\d+)/g)) {
      fromCards.add(hit[1]);
    }
  }
  if (fromCards.size) return [...fromCards];

  const mentioned = (ctx?.mentionedJid || []).map(digits).filter(Boolean);
  if (mentioned.length) return [...new Set(mentioned)];

  const typed = args
    .join(" ")
    .split(/[,\n]/)
    .map(typedNumber)
    .filter(Boolean);
  if (typed.length) return [...new Set(typed)];

  if (ctx?.participant) {
    const d = digits(ctx.participant);
    if (d) return [d];
  }
  return [];
}

function addTo(list, ids) {
  const added = [];
  for (const id of ids) {
    if (!state[list].includes(id)) {
      state[list].push(id);
      added.push(id);
    }
  }
  save();
  return added;
}

function delFrom(list, ids) {
  const removed = ids.filter((id) => state[list].includes(id));
  state[list] = state[list].filter((id) => !ids.includes(id));
  save();
  return removed;
}

export const addUsers = (ids) => addTo("users", ids);
export const delUsers = (ids) => delFrom("users", ids);
export const addAdmins = (ids) => addTo("admins", ids);
export const delAdmins = (ids) => delFrom("admins", ids);
export const addBanned = (ids) => addTo("banned", ids);
export const delBanned = (ids) => delFrom("banned", ids);

export function addGroup(jid) {
  if (state.groups.includes(jid)) return false;
  state.groups.push(jid);
  save();
  return true;
}

export function delGroup(jid) {
  if (!state.groups.includes(jid)) return false;
  state.groups = state.groups.filter((g) => g !== jid);
  save();
  return true;
}

export function setMode(mode) {
  state.mode = mode;
  save();
}

export const isAntideleteOn = (jid) =>
  state.antideleteAll || state.antidelete.includes(jid);

export const isAntiViewOnceOn = (jid) =>
  state.antiviewonceAll || state.antiviewonce.includes(jid);

export function setChatFeature(list, jid, on) {
  const has = state[list].includes(jid);
  if (on && !has) state[list].push(jid);
  if (!on && has) state[list] = state[list].filter((g) => g !== jid);
  save();
}

export function setGlobalFlag(flag, on) {
  state[flag] = Boolean(on);
  save();
}

export function setMaintenance(on, text = "") {
  state.maintenance = { on: Boolean(on), text };
  save();
}

const notified = new Map();

export async function notifyNoAccess(sock, msg, jid) {
  if (!CONFIG.NOTIF_NO_ACCESS || isGroup(jid)) return;
  const now = Date.now();
  if (now - (notified.get(jid) || 0) < 10 * 60 * 1000) return;
  notified.set(jid, now);
  await sock.sendMessage(
    jid,
    { text: "⛔ Kamu belum punya akses ke bot ini. Hubungi owner untuk minta akses." },
    { quoted: msg },
  );
}
