import { digits, isAdmin } from "./access.js";
import {
  settings,
  addWarn,
  clearWarn,
  getMeta,
  isGroupAdminMsg,
  isBotAdmin,
  invalidateMeta,
  WARN_LIMIT,
} from "./groups.js";
import { extractText } from "./util.js";

const WA_LINK = /chat\.whatsapp\.com\/[A-Za-z0-9]{10,}/i;
const ANY_LINK = /https?:\/\/\S+|chat\.whatsapp\.com\/\S+|\bwww\.\S+\.\S+/i;

export async function handleAntiLink(sock, msg) {
  const jid = msg.key?.remoteJid;
  if (!jid?.endsWith("@g.us") || msg.key.fromMe) return false;

  const cfg = settings(jid);
  if (!cfg.antilink) return false;
  if (!(cfg.antilinkMode === "all" ? ANY_LINK : WA_LINK).test(extractText(msg))) return false;
  if (isAdmin(msg)) return false;

  let meta;
  try {
    meta = await getMeta(sock, jid);
  } catch {
    return false;
  }
  if (isGroupAdminMsg(meta, msg) || !isBotAdmin(sock, meta)) return false;

  const who = msg.key.participant;
  if (!who) return false;
  const id = digits(who);
  await sock.sendMessage(jid, { delete: msg.key }).catch(() => {});
  const count = addWarn(jid, id);
  await sock.sendMessage(jid, {
    text: `🚫 @${id} mengirim link yang dilarang di grup ini.\nPeringatan ${count}/${WARN_LIMIT}.`,
    mentions: [who],
  });
  if (count >= WARN_LIMIT) {
    await sock.groupParticipantsUpdate(jid, [who], "remove").catch(() => {});
    clearWarn(jid, id);
    invalidateMeta(jid);
  }
  return true;
}
