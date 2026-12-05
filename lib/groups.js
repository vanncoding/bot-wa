import { jsonStore } from "./db.js";
import { digits, senderIds } from "./access.js";

export const WARN_LIMIT = 3;

const db = jsonStore("groups", { groups: {} });

export function settings(jid) {
  return (db.data.groups[jid] ||= {
    antilink: false,
    antilinkMode: "wa",
    welcome: false,
    welcomeText: "",
    rules: "",
    warns: {},
  });
}

export const saveSettings = () => db.save();

export function addWarn(jid, id) {
  const cfg = settings(jid);
  cfg.warns[id] = (cfg.warns[id] || 0) + 1;
  saveSettings();
  return cfg.warns[id];
}

export function clearWarn(jid, id) {
  const cfg = settings(jid);
  const had = cfg.warns[id] || 0;
  delete cfg.warns[id];
  saveSettings();
  return had;
}

const metaCache = new Map();

export async function getMeta(sock, jid, force = false) {
  const hit = metaCache.get(jid);
  if (!force && hit && Date.now() - hit.at < 60_000) return hit.meta;
  const meta = await sock.groupMetadata(jid);
  metaCache.set(jid, { meta, at: Date.now() });
  return meta;
}

export const invalidateMeta = (jid) => metaCache.delete(jid);

export const participantIds = (p) =>
  [p.id, p.jid, p.lid, p.phoneNumber].map(digits).filter(Boolean);

export function adminIdSet(meta) {
  const set = new Set();
  for (const p of meta.participants || []) {
    if (p.admin) participantIds(p).forEach((id) => set.add(id));
  }
  return set;
}

export const isGroupAdminMsg = (meta, msg) => {
  const admins = adminIdSet(meta);
  return senderIds(msg).some((id) => admins.has(id));
};

export const botIds = (sock) =>
  [sock.user?.id, sock.user?.lid].map(digits).filter(Boolean);

export const isBotAdmin = (sock, meta) => {
  const admins = adminIdSet(meta);
  return botIds(sock).some((id) => admins.has(id));
};

export const findParticipant = (meta, id) =>
  (meta.participants || []).find((p) => participantIds(p).includes(id));
