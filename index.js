import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  Browsers,
  proto,
} from "@whiskeysockets/baileys";
import pino from "pino";
import qrcode from "qrcode-terminal";
import readline from "node:readline";

import { CONFIG } from "./config.js";
import { mediaToSticker, videoToMp3, webpToPng } from "./lib/media.js";
import { sendSoundSticker } from "./lib/soundSticker.js";
import { validateUrl, downloadVideo, downloadAudio } from "./lib/downloader.js";

const logger = pino({ level: "silent" });
let isProcessing = false;
const recentMessages = new Map();

function jsonReplacer(_key, val) {
  if (val && val.type === "Buffer" && Array.isArray(val.data)) {
    return `<Buffer ${val.data.length} bytes>`;
  }
  if (val instanceof Uint8Array) {
    return `<Uint8Array ${val.length} bytes>`;
  }
  return val;
}

function inspectWebpChunks(buf) {
  if (!buf || buf.length < 12) return { valid: false };
  const riff = buf.subarray(0, 4).toString("ascii");
  const webp = buf.subarray(8, 12).toString("ascii");
  if (riff !== "RIFF" || webp !== "WEBP") {
    return { valid: false, header: `${riff}/${webp}`, size: buf.length };
  }

  const chunks = [];
  let exifText = null;
  let offset = 12;
  while (offset + 8 <= buf.length) {
    const id = buf.subarray(offset, offset + 4).toString("ascii");
    const size = buf.readUInt32LE(offset + 4);
    chunks.push(`${id}(${size}B)`);
    if (id === "EXIF" && offset + 8 + size <= buf.length) {
      const raw = buf.subarray(offset + 8, offset + 8 + size).toString("utf8");
      const jsonStart = raw.indexOf("{");
      exifText =
        jsonStart >= 0
          ? raw.slice(jsonStart).replace(/\0+$/, "")
          : raw.slice(0, 200);
    }
    offset += 8 + size + (size % 2);
  }
  return { valid: true, size: buf.length, chunks, exifText };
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

    const fullMsg = ctx.stanzaId ? recentMessages.get(ctx.stanzaId) : null;
    const rawTarget = fullMsg?.message || ctx.quotedMessage;

    const stickerFields = Object.keys(
      proto?.Message?.StickerMessage?.prototype || {},
    );
    const msgTypes = Object.keys(proto?.Message?.prototype || {}).filter((k) =>
      /sticker|audio|sound|music/i.test(k),
    );

    let webpInfo = "tidak ada / gagal diunduh";
    try {
      const dlTarget = fullMsg || { key: msg.key, message: ctx.quotedMessage };
      const buf = await downloadMediaMessage(
        dlTarget,
        "buffer",
        {},
        { logger },
      );
      webpInfo = inspectWebpChunks(buf);
    } catch (e) {
      webpInfo = `error: ${e.message}`;
    }

    const report = [
      `SOURCE: ${fullMsg ? "FULL_MSG" : "QUOTED_ONLY"}`,
      `RAW_MESSAGE:\n${JSON.stringify(rawTarget, jsonReplacer, 2)}`,
      `WEBP_INFO:\n${JSON.stringify(webpInfo, null, 2)}`,
      `PROTO_STICKER_FIELDS:\n${JSON.stringify(stickerFields)}`,
      `PROTO_MATCH_TYPES:\n${JSON.stringify(msgTypes)}`,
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

    await sendSoundSticker(sock, jid, buffer, msg, { duration, contain });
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
  });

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
        if (shouldReconnect) {
          setTimeout(() => startBot(cleanPhone), 2000);
        }
      }
    },
  );

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;

    for (const msg of messages) {
      if (!msg.message || msg.key.remoteJid === "status@broadcast") continue;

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
        await handler(sock, msg, jid, args);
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
