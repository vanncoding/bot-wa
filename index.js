import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  Browsers,
  proto,
} from "@whiskeysockets/baileys";
import fs from "node:fs";
import pino from "pino";
import qrcode from "qrcode-terminal";
import readline from "node:readline";

import { CONFIG } from "./config.js";
import { mediaToSticker, videoToMp3, webpToPng } from "./lib/media.js";
import { sendSoundSticker } from "./lib/soundSticker.js";
import { validateUrl, downloadVideo, downloadAudio } from "./lib/downloader.js";
import { hasAccess, isOwner, notifyNoAccess } from "./lib/access.js";
import { accessCommands, OWNER_ONLY } from "./lib/accessCommands.js";

const logger = pino({ level: "silent" });
let isProcessing = false;
const recentMessages = new Map();
const handledIds = new Set();
const BOOT_TS = Math.floor(Date.now() / 1000);
let reconnectTimer = null;
const sentCache = new Map();

function rememberSent(id, message) {
  if (!id || !message) return;
  sentCache.set(id, message);
  if (sentCache.size > 300) sentCache.delete(sentCache.keys().next().value);
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error("Proses terlalu lama, dibatalkan.")),
      ms,
    );
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function msgTime(ts) {
  if (ts == null) return 0;
  if (typeof ts === "number") return ts;
  if (typeof ts.toNumber === "function") return ts.toNumber();
  return Number(ts.low ?? ts) || 0;
}
const recentRawDecodes = [];
let decodeHookCalls = 0;
let decodeHookError = null;

try {
  const origDecode = proto.Message.decode.bind(proto.Message);
  proto.Message.decode = function (reader, length) {
    decodeHookCalls++;
    let raw = null;
    if (reader instanceof Uint8Array) {
      raw = Buffer.from(reader);
    } else if (reader && reader.buf instanceof Uint8Array) {
      const start = reader.pos || 0;
      const end = length !== undefined ? start + length : reader.len;
      raw = Buffer.from(reader.buf.subarray(start, end));
    }
    const decoded = origDecode(reader, length);
    if (raw && raw.length > 0) {
      const keys = decoded
        ? Object.keys(decoded).filter((k) => decoded[k] != null)
        : [];
      recentRawDecodes.push({
        ts: Date.now(),
        len: raw.length,
        keys,
        raw,
      });
      if (recentRawDecodes.length > 25) recentRawDecodes.shift();
    }
    return decoded;
  };
} catch (e) {
  decodeHookError = e.message;
}

function readVarint(buf, offset) {
  let result = 0n;
  let shift = 0n;
  let pos = offset;
  while (pos < buf.length) {
    const b = buf[pos++];
    result |= BigInt(b & 0x7f) << shift;
    if ((b & 0x80) === 0) return { value: result, next: pos };
    shift += 7n;
    if (shift > 70n) return null;
  }
  return null;
}

function isPrintableAscii(buf) {
  if (buf.length === 0) return false;
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] < 0x20 || buf[i] > 0x7e) return false;
  }
  return true;
}

function decodeRawProto(buf, depth = 0) {
  if (!buf || buf.length === 0) return null;
  const out = {};
  let pos = 0;
  let count = 0;

  while (pos < buf.length) {
    const tagRes = readVarint(buf, pos);
    if (!tagRes) return null;
    pos = tagRes.next;

    const field = Number(tagRes.value >> 3n);
    const wire = Number(tagRes.value & 7n);
    if (field <= 0 || field > 10000) return null;

    let val;
    if (wire === 0) {
      const v = readVarint(buf, pos);
      if (!v) return null;
      pos = v.next;
      val =
        v.value <= BigInt(Number.MAX_SAFE_INTEGER)
          ? Number(v.value)
          : v.value.toString();
    } else if (wire === 1) {
      if (pos + 8 > buf.length) return null;
      val = `<fixed64 ${buf.subarray(pos, pos + 8).toString("hex")}>`;
      pos += 8;
    } else if (wire === 2) {
      const lenRes = readVarint(buf, pos);
      if (!lenRes) return null;
      const len = Number(lenRes.value);
      pos = lenRes.next;
      if (len < 0 || pos + len > buf.length) return null;
      const sub = buf.subarray(pos, pos + len);
      pos += len;

      if (isPrintableAscii(sub)) {
        val = sub.toString("utf8");
      } else {
        const nested = depth < 4 ? decodeRawProto(sub, depth + 1) : null;
        val =
          nested || `<bytes ${len}B ${sub.subarray(0, 12).toString("hex")}>`;
      }
    } else if (wire === 5) {
      if (pos + 4 > buf.length) return null;
      val = `<fixed32 ${buf.subarray(pos, pos + 4).toString("hex")}>`;
      pos += 4;
    } else {
      return null;
    }

    const key = `f${field}`;
    if (out[key] === undefined) {
      out[key] = val;
    } else if (Array.isArray(out[key])) {
      out[key].push(val);
    } else {
      out[key] = [out[key], val];
    }
    count++;
  }

  return count > 0 ? out : null;
}

function askQuestion(prompt) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) =>
    rl.question(prompt, (ans) => {
      rl.close();
      resolve(ans.trim());
    }),
  );
}

function extractText(msg) {
  const m = msg.message;
  if (!m) return "";
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    ""
  ).trim();
}

function getTargetMedia(msg) {
  const m = msg.message || {};
  if (m.imageMessage) return { type: "image", raw: msg };
  if (m.videoMessage) return { type: "video", raw: msg };
  if (m.stickerMessage) return { type: "sticker", raw: msg };

  const quoted = m.extendedTextMessage?.contextInfo?.quotedMessage;
  if (!quoted) return null;

  const fakeMsg = { key: msg.key, message: quoted };
  if (quoted.imageMessage) return { type: "image", raw: fakeMsg };
  if (quoted.videoMessage) return { type: "video", raw: fakeMsg };
  if (quoted.stickerMessage) return { type: "sticker", raw: fakeMsg };

  return null;
}

const commands = {
  ...accessCommands,
  async menu(sock, msg, jid) {
    const p = CONFIG.PREFIX;
    const text = [
      "╭━━━「 *VANN BOT WA🤖💻* 」━━━",
      "│ Halo! Pilih perintah di bawah",
      "│ untuk mulai menggunakan bot.",
      "╰━━━━━━━━━━━━━━━━━━━━━━",
      "",
      "╭─「 *🎨 STIKER & MEDIA* 」",
      `│ ▸ \`${p}sa\` — Video jadi stiker bersuara`,
      `│ ▸ \`${p}s\` / \`${p}sticker\` — Foto/video jadi stiker`,
      `│ ▸ \`${p}toimg\` — Stiker jadi gambar PNG`,
      `│ ▸ \`${p}tomp3\` — Video jadi audio MP3`,
      "╰──────────────────────",
      "",
      "╭─「 *📥 DOWNLOADER* 」",
      `│ ▸ \`${p}tt <link>\` — Video TikTok`,
      `│ ▸ \`${p}ig <link>\` — Video / Reels IG`,
      `│ ▸ \`${p}yt <link>\` — Video YouTube`,
      `│ ▸ \`${p}ytmp3 <link>\` — Audio MP3 YouTube`,
      "╰──────────────────────",
      "",
      "╭─「 *⚙️ UTILITAS* 」",
      `│ ▸ \`${p}menu\` — Daftar perintah & panduan`,
      `│ ▸ \`${p}ping\` — Cek respon server bot`,
      `│ ▸ \`${p}id\` — Lihat ID & status akses kamu`,
      "╰──────────────────────",
      "",
      "╭─「 *📖 CARA PAKAI* 」",
      "│ *1. Bikin Stiker*",
      `│    Kirim foto/video pakai caption \`${p}s\``,
      `│    atau \`${p}sa\`, bisa juga *reply* media`,
      "│    yang sudah ada di chat.",
      "│",
      "│ *2. Opsi Tambahan Stiker*",
      `│    • \`${p}sa 5\` → potong 5 detik pertama`,
      `│    • \`${p}sa contain\` → ukuran utuh (no crop)`,
      `│    • \`${p}sa 5 contain\` → gabung keduanya`,
      `│    _(Maksimal durasi ${CONFIG.MAX_VIDEO_SECONDS} detik)_`,
      "│",
      "│ *3. Download Video / Audio*",
      "│    Ketik perintah lalu tempel linknya.",
      `│    Contoh: \`${p}tt https://vt.tiktok.com/...\``,
      "╰──────────────────────",
    ].join("\n");

    await sock.sendMessage(jid, { text }, { quoted: msg });
  },

  async ping(sock, msg, jid) {
    const start = Date.now();
    const sent = await sock.sendMessage(
      jid,
      { text: "📡 *Mengukur respon...*" },
      { quoted: msg },
    );
    const ms = Date.now() - start;
    const text = [
      "⚡ *VANN BOT WA🤖💻*",
      `• Status: *Online*`,
      `• Kecepatan: *${ms} ms*`,
    ].join("\n");
    await sock.sendMessage(jid, { text, edit: sent.key });
  },

  async cek(sock, msg, jid) {
    const ctx = msg.message?.extendedTextMessage?.contextInfo;
    if (!ctx?.quotedMessage) {
      return sock.sendMessage(
        jid,
        { text: "⚠️ Reply stiker bersuaranya dengan `.cek`" },
        { quoted: msg },
      );
    }

    let baileysVer = "unknown";
    try {
      const pkg = JSON.parse(
        fs.readFileSync(
          "./node_modules/@whiskeysockets/baileys/package.json",
          "utf8",
        ),
      );
      baileysVer = pkg.version;
    } catch {}

    const unknownDecodes = recentRawDecodes
      .filter(
        (d) =>
          d.keys.length === 0 ||
          (d.keys.length === 1 && d.keys[0] === "messageContextInfo"),
      )
      .slice(-2)
      .map((d) => ({
        len: d.len,
        keys: d.keys,
        wire: decodeRawProto(d.raw),
      }));

    const summary = recentRawDecodes.slice(-6).map((d) => ({
      len: d.len,
      keys: d.keys,
    }));

    const report = [
      `BAILEYS: ${baileysVer} | HOOK_CALLS: ${decodeHookCalls} | HOOK_ERR: ${decodeHookError || "none"}`,
      `RECENT_DECODES:\n${JSON.stringify(summary)}`,
      `UNKNOWN_WIRE:\n${JSON.stringify(unknownDecodes, null, 2)}`,
    ].join("\n\n");

    console.log("\n=== HASIL .CEK ===\n" + report + "\n==================\n");
    await sock.sendMessage(
      jid,
      { text: report.slice(0, 4000) },
      { quoted: msg },
    );
  },

  async s(sock, msg, jid, args) {
    const p = CONFIG.PREFIX;
    const media = getTargetMedia(msg);
    if (!media || !["image", "video"].includes(media.type)) {
      const text = [
        "⚠️ *Media tidak ditemukan!*",
        `Kirim atau *reply* foto/video dengan perintah \`${p}s\``,
        "",
        `*Contoh:* \`${p}s\` atau \`${p}s contain\``,
      ].join("\n");
      return sock.sendMessage(jid, { text }, { quoted: msg });
    }

    const contain = args.includes("contain");
    const durArg = args.find((a) => /^\d+$/.test(a));
    await sock.sendMessage(
      jid,
      { text: "⏳ *Sedang membuat stiker...*" },
      { quoted: msg },
    );

    const buffer = await downloadMediaMessage(
      media.raw,
      "buffer",
      {},
      { logger },
    );
    const sticker = await mediaToSticker(buffer, {
      isVideo: media.type === "video",
      duration: durArg ? Number(durArg) : CONFIG.MAX_VIDEO_SECONDS,
      contain,
    });

    await sock.sendMessage(jid, { sticker }, { quoted: msg });
  },

  async sticker(sock, msg, jid, args) {
    return commands.s(sock, msg, jid, args);
  },

  async sa(sock, msg, jid, args) {
    const p = CONFIG.PREFIX;
    const media = getTargetMedia(msg);
    if (!media || media.type !== "video") {
      const text = [
        "⚠️ *Video tidak ditemukan!*",
        `Kirim atau *reply* video dengan perintah \`${p}sa\``,
        "",
        "*Contoh pemakaian:*",
        `• \`${p}sa\` (otomatis maks ${CONFIG.MAX_VIDEO_SECONDS} detik)`,
        `• \`${p}sa 5\` (ambil 5 detik pertama)`,
        `• \`${p}sa contain\` (tanpa crop)`,
      ].join("\n");
      return sock.sendMessage(jid, { text }, { quoted: msg });
    }

    const contain = args.includes("contain");
    const durArg = args.find((a) => /^\d+$/.test(a));
    const duration = durArg ? Number(durArg) : CONFIG.MAX_VIDEO_SECONDS;

    const soundOpts = {
      duration,
      contain,
      wrap: args.includes("plain")
        ? "plain"
        : args.includes("wrapped")
          ? "wrapped"
          : undefined,
      sidecar: args.includes("nosc")
        ? "off"
        : args.includes("next")
          ? "next"
          : args.includes("prev")
            ? "prev"
            : undefined,
      forceSeparate: args.includes("separate"),
    };

    await sock.sendMessage(
      jid,
      { text: "🎵 *Sedang memproses stiker bersuara...*" },
      { quoted: msg },
    );
    const buffer = await downloadMediaMessage(
      media.raw,
      "buffer",
      {},
      { logger },
    );

    const result = await sendSoundSticker(sock, jid, buffer, msg, soundOpts);
    if (result.mode === "fallback" && !soundOpts.forceSeparate) {
      await sock.sendMessage(
        jid,
        {
          text: `⚠️ Stiker bersuara asli gagal dikirim (${result.reason || "tidak diketahui"}), jadi dikirim stiker + VN terpisah.`,
        },
        { quoted: msg },
      );
    }
  },

  async toimg(sock, msg, jid) {
    const media = getTargetMedia(msg);
    if (!media || media.type !== "sticker") {
      return sock.sendMessage(
        jid,
        {
          text: `⚠️ *Reply stiker* yang mau diubah dengan \`${CONFIG.PREFIX}toimg\``,
        },
        { quoted: msg },
      );
    }

    await sock.sendMessage(
      jid,
      { text: "🖼️ *Mengubah stiker ke gambar...*" },
      { quoted: msg },
    );
    const buffer = await downloadMediaMessage(
      media.raw,
      "buffer",
      {},
      { logger },
    );
    const png = await webpToPng(buffer);
    await sock.sendMessage(
      jid,
      { image: png, caption: "✅ *Berhasil diubah ke PNG!*" },
      { quoted: msg },
    );
  },

  async tomp3(sock, msg, jid) {
    const media = getTargetMedia(msg);
    if (!media || media.type !== "video") {
      return sock.sendMessage(
        jid,
        {
          text: `⚠️ Kirim atau *reply video* dengan \`${CONFIG.PREFIX}tomp3\``,
        },
        { quoted: msg },
      );
    }

    await sock.sendMessage(
      jid,
      { text: "🎧 *Mengambil audio MP3 dari video...*" },
      { quoted: msg },
    );
    const buffer = await downloadMediaMessage(
      media.raw,
      "buffer",
      {},
      { logger },
    );
    const mp3 = await videoToMp3(buffer);
    await sock.sendMessage(
      jid,
      { audio: mp3, mimetype: "audio/mpeg" },
      { quoted: msg },
    );
  },

  async tt(sock, msg, jid, args) {
    return handleVideoDownload(
      sock,
      msg,
      jid,
      args[0],
      "tiktok",
      "TikTok",
      "tt",
    );
  },

  async ig(sock, msg, jid, args) {
    return handleVideoDownload(
      sock,
      msg,
      jid,
      args[0],
      "ig",
      "Instagram",
      "ig",
    );
  },

  async yt(sock, msg, jid, args) {
    return handleVideoDownload(sock, msg, jid, args[0], "yt", "YouTube", "yt");
  },

  async ytmp3(sock, msg, jid, args) {
    const url = args[0];
    if (!url || !validateUrl(url, "yt")) {
      const text = [
        "⚠️ *Link YouTube tidak valid!*",
        `Contoh: \`${CONFIG.PREFIX}ytmp3 https://youtu.be/xxxxx\``,
      ].join("\n");
      return sock.sendMessage(jid, { text }, { quoted: msg });
    }

    await sock.sendMessage(
      jid,
      { text: "🎧 *Mengunduh audio YouTube, tunggu sebentar...*" },
      { quoted: msg },
    );
    const audio = await downloadAudio(url);
    await sock.sendMessage(
      jid,
      { audio, mimetype: "audio/mpeg" },
      { quoted: msg },
    );
  },
};

async function handleVideoDownload(sock, msg, jid, url, platform, label, cmd) {
  if (!url || !validateUrl(url, platform)) {
    const text = [
      `⚠️ *Link ${label} tidak valid!*`,
      `Contoh: \`${CONFIG.PREFIX}${cmd} <tempel link ${label}>\``,
    ].join("\n");
    return sock.sendMessage(jid, { text }, { quoted: msg });
  }

  await sock.sendMessage(
    jid,
    { text: `📥 *Mengunduh video ${label}, tunggu sebentar...*` },
    { quoted: msg },
  );
  const video = await downloadVideo(url);
  await sock.sendMessage(
    jid,
    { video, caption: `✅ *Selesai!* Video ${label} — _VANN BOT WA🤖💻_` },
    { quoted: msg },
  );
}

async function startBot(savedPhone = null) {
  const { state, saveCreds } = await useMultiFileAuthState("./auth");
  const { version } = await fetchLatestBaileysVersion();

  let cleanPhone = savedPhone;
  if (CONFIG.USE_PAIRING_CODE && !state.creds.registered && !cleanPhone) {
    const phone = await askQuestion("Masukkan nomor WA bot (format 628xxx): ");
    cleanPhone = phone.replace(/[^0-9]/g, "");
  }

  const sock = makeWASocket({
    version,
    auth: state,
    logger,
    browser: Browsers.ubuntu("Chrome"),
    printQRInTerminal: false,
    getMessage: async (key) =>
      sentCache.get(key.id) || recentMessages.get(key.id)?.message || undefined,
  });

  const rawSend = sock.sendMessage.bind(sock);
  sock.sendMessage = async (...args) => {
    const sent = await rawSend(...args);
    rememberSent(sent?.key?.id, sent?.message);
    return sent;
  };

  const rawRelay = sock.relayMessage.bind(sock);
  sock.relayMessage = async (jid, message, opts) => {
    rememberSent(opts?.messageId, message);
    return rawRelay(jid, message, opts);
  };

  let pairingRequested = false;

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on(
    "connection.update",
    async ({ connection, lastDisconnect, qr }) => {
      if (
        qr &&
        CONFIG.USE_PAIRING_CODE &&
        !state.creds.registered &&
        !pairingRequested
      ) {
        pairingRequested = true;
        try {
          const code = await sock.requestPairingCode(cleanPhone);
          const formatted = code?.match(/.{1,4}/g)?.join("-") || code;
          console.log(`\nPairing Code: ${formatted}`);
          console.log(
            "Buka WA > Perangkat Tertaut > Tautkan dengan nomor telepon.\n",
          );
        } catch (err) {
          console.error("Gagal meminta pairing code:", err.message);
        }
      }

      if (qr && !CONFIG.USE_PAIRING_CODE) {
        qrcode.generate(qr, { small: true });
      }

      if (connection === "open") {
        console.log("VANN BOT WA tersambung!");
      }

      if (connection === "close") {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
        console.log(
          `Koneksi terputus (code: ${statusCode}). Reconnect: ${shouldReconnect}`,
        );
        if (statusCode === DisconnectReason.connectionReplaced) {
          console.log(
            "Sesi dipakai di tempat lain. Pastikan hanya ada 1 bot yang jalan.",
          );
          return;
        }
        if (shouldReconnect) {
          try {
            sock.ev.removeAllListeners("messages.upsert");
          } catch {}
          clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(() => startBot(cleanPhone), 2000);
        }
      }
    },
  );

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;

    for (const msg of messages) {
      if (!msg.message || msg.key.remoteJid === "status@broadcast") continue;

      const msgId = msg.key?.id;
      if (msgId) {
        if (handledIds.has(msgId)) continue;
        handledIds.add(msgId);
        if (handledIds.size > 1000) {
          handledIds.delete(handledIds.values().next().value);
        }
      }

      const sentAt = msgTime(msg.messageTimestamp);
      const now = Math.floor(Date.now() / 1000);
      if (sentAt && (sentAt < BOOT_TS - 15 || now - sentAt > 180)) continue;

      if (msg.key?.id) {
        recentMessages.set(msg.key.id, msg);
        if (recentMessages.size > 50) {
          const oldestKey = recentMessages.keys().next().value;
          recentMessages.delete(oldestKey);
        }
      }

      const text = extractText(msg);
      if (!text.startsWith(CONFIG.PREFIX)) continue;

      const [rawCmd, ...args] = text
        .slice(CONFIG.PREFIX.length)
        .trim()
        .split(/\s+/);
      const cmdName = rawCmd?.toLowerCase();
      const handler = commands[cmdName];
      if (!handler) continue;

      const jid = msg.key.remoteJid;

      if (cmdName !== "id" && !hasAccess(msg)) {
        await notifyNoAccess(sock, msg, jid);
        continue;
      }

      if (OWNER_ONLY.has(cmdName) && !isOwner(msg)) {
        await sock.sendMessage(
          jid,
          { text: "⚠️ Perintah ini khusus owner." },
          { quoted: msg },
        );
        continue;
      }

      if (isProcessing) {
        await sock.sendMessage(
          jid,
          {
            text: "⏳ *Antrean penuh:* Bot masih memproses permintaan lain, coba beberapa detik lagi ya.",
          },
          { quoted: msg },
        );
        continue;
      }

      isProcessing = true;
      try {
        await withTimeout(handler(sock, msg, jid, args), 240000);
      } catch (err) {
        console.error(`[ERROR .${cmdName}]`, err);
        await sock.sendMessage(
          jid,
          {
            text: `❌ *Gagal menjalankan \`${CONFIG.PREFIX}${cmdName}\`*\n_${err.message}_`,
          },
          { quoted: msg },
        );
      } finally {
        isProcessing = false;
      }
    }
  });
}

startBot();
