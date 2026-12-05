import { downloadMediaMessage } from "@whiskeysockets/baileys";
import pino from "pino";

const logger = pino({ level: "silent" });

const WRAPPERS = [
  "ephemeralMessage",
  "viewOnceMessage",
  "viewOnceMessageV2",
  "viewOnceMessageV2Extension",
  "documentWithCaptionMessage",
  "editedMessage",
];

export function unwrap(message) {
  let m = message;
  for (let i = 0; i < 5 && m; i++) {
    const key = WRAPPERS.find((k) => m[k]?.message);
    if (!key) break;
    m = m[key].message;
  }
  return m || {};
}

const textOf = (m) =>
  m.conversation ||
  m.extendedTextMessage?.text ||
  m.imageMessage?.caption ||
  m.videoMessage?.caption ||
  "";

export const extractText = (msg) => textOf(unwrap(msg.message)).trim();

export function contextOf(msg) {
  const m = unwrap(msg.message);
  const body =
    m.extendedTextMessage ||
    m.imageMessage ||
    m.videoMessage ||
    m.audioMessage ||
    m.stickerMessage ||
    m.documentMessage ||
    m.contactMessage ||
    m.contactsArrayMessage;
  return body?.contextInfo;
}

export function quotedText(msg) {
  const quoted = contextOf(msg)?.quotedMessage;
  return quoted ? textOf(unwrap(quoted)) : "";
}

export function getTargetMedia(msg) {
  const m = unwrap(msg.message);
  if (m.imageMessage) return { type: "image", raw: msg };
  if (m.videoMessage) return { type: "video", raw: msg };
  if (m.stickerMessage) return { type: "sticker", raw: msg };
  if (m.audioMessage) return { type: "audio", raw: msg };

  const quoted = contextOf(msg)?.quotedMessage;
  if (!quoted) return null;
  const q = unwrap(quoted);
  const fake = { key: msg.key, message: quoted };
  if (q.imageMessage) return { type: "image", raw: fake };
  if (q.videoMessage) return { type: "video", raw: fake };
  if (q.stickerMessage) return { type: "sticker", raw: fake };
  if (q.audioMessage) return { type: "audio", raw: fake };
  return null;
}

export function downloadMedia(sock, media) {
  return downloadMediaMessage(
    media.raw,
    "buffer",
    {},
    { logger, reuploadRequest: sock.updateMediaMessage },
  );
}

export function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

export const fillPrefix = (text, prefix) => String(text).replaceAll("{p}", prefix);
