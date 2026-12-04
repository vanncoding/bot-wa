import { digits, isAntideleteOn, isAntiViewOnceOn } from "./access.js";
import { recentMessages } from "./store.js";
import { unwrap, downloadMedia } from "./util.js";

const MEDIA_KINDS = [
  ["imageMessage", "image"],
  ["videoMessage", "video"],
  ["stickerMessage", "sticker"],
  ["audioMessage", "audio"],
  ["documentMessage", "document"],
];

export async function handleRevoke(sock, msg) {
  const proto = msg.message?.protocolMessage;
  if (!proto || proto.type !== 0 || !proto.key?.id) return false;

  const jid = msg.key.remoteJid;
  if (!isAntideleteOn(jid)) return true;

  const original = recentMessages.get(proto.key.id);
  if (!original?.message || original.key?.fromMe) return true;

  const who = original.pushName || digits(original.key.participant || original.key.remoteJid);
  const header = `🗑 *Pesan dihapus*\n👤 ${who}`;
  const inner = unwrap(original.message);
  const text = inner.conversation || inner.extendedTextMessage?.text;

  if (text) {
    await sock.sendMessage(jid, { text: `${header}\n\n${text}` });
    return true;
  }

  const hit = MEDIA_KINDS.find(([key]) => inner[key]);
  if (!hit) {
    await sock.sendMessage(jid, { text: `${header}\n\n_(jenis pesan ini tidak bisa ditampilkan)_` });
    return true;
  }

  const [key, kind] = hit;
  let buffer;
  try {
    buffer = await downloadMedia(sock, { raw: original });
  } catch {
    await sock.sendMessage(jid, { text: `${header}\n\n_(${kind} tidak bisa diambil lagi)_` });
    return true;
  }

  const caption = `${header}${inner[key].caption ? `\n\n${inner[key].caption}` : ""}`;
  if (kind === "image") await sock.sendMessage(jid, { image: buffer, caption });
  else if (kind === "video") await sock.sendMessage(jid, { video: buffer, caption });
  else if (kind === "sticker") {
    await sock.sendMessage(jid, { text: header });
    await sock.sendMessage(jid, { sticker: buffer });
  } else if (kind === "audio") {
    await sock.sendMessage(jid, { text: header });
    await sock.sendMessage(jid, {
      audio: buffer,
      mimetype: inner.audioMessage.mimetype || "audio/ogg; codecs=opus",
      ptt: Boolean(inner.audioMessage.ptt),
    });
  } else {
    await sock.sendMessage(jid, {
      document: buffer,
      mimetype: inner.documentMessage.mimetype || "application/octet-stream",
      fileName: inner.documentMessage.fileName || "file",
      caption,
    });
  }
  return true;
}

const noticeAt = new Map();

async function noticeEmpty(sock, jid, who) {
  if (Date.now() - (noticeAt.get(jid) || 0) < 10 * 60_000) return;
  noticeAt.set(jid, Date.now());
  await sock.sendMessage(jid, {
    text: `ℹ️ Ada pesan sekali-lihat dari ${who}, tapi WhatsApp tidak mengirim isinya ke perangkat bot ini. Lihat README bagian "Foto sekali-lihat tidak muncul".`,
  });
}

export async function handleViewOnce(sock, msg) {
  const jid = msg.key?.remoteJid;
  if (!jid || msg.key.fromMe || !isAntiViewOnceOn(jid)) return;

  const raw = msg.message || {};
  const wrapped = raw.viewOnceMessage || raw.viewOnceMessageV2 || raw.viewOnceMessageV2Extension;
  const inner = unwrap(raw);
  const kind = ["imageMessage", "videoMessage", "audioMessage"].find((k) => inner[k]);
  if (!wrapped && !(kind && inner[kind].viewOnce)) return;

  const who = msg.pushName || digits(msg.key.participant || msg.key.remoteJid);
  if (!kind || !inner[kind].mediaKey) {
    console.log("[viewonce] amplop kosong, WhatsApp tidak mengirim isi media ke perangkat ini");
    await noticeEmpty(sock, jid, who);
    return;
  }

  let buffer;
  try {
    buffer = await downloadMedia(sock, { raw: msg });
  } catch (err) {
    console.log("[viewonce] gagal mengambil media:", err.message);
    return;
  }

  const caption = inner[kind].caption ? `\n\n${inner[kind].caption}` : "";
  if (kind === "imageMessage") {
    await sock.sendMessage(jid, { image: buffer, caption: `👁 *Foto sekali-lihat* dari ${who}${caption}` });
  } else if (kind === "videoMessage") {
    await sock.sendMessage(jid, { video: buffer, caption: `👁 *Video sekali-lihat* dari ${who}${caption}` });
  } else {
    await sock.sendMessage(jid, { text: `👁 *Audio sekali-lihat* dari ${who}` });
    await sock.sendMessage(jid, {
      audio: buffer,
      mimetype: inner.audioMessage.mimetype || "audio/ogg; codecs=opus",
      ptt: true,
    });
  }
}
