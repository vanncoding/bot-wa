import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  Browsers,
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
    const text = [
      "*BOT WA TERMUX*",
      "",
      "*Stiker & Media*",
      `• *${CONFIG.PREFIX}sa [detik] [contain]* — Video jadi stiker bersuara (maks ${CONFIG.MAX_VIDEO_SECONDS}d)`,
      `• *${CONFIG.PREFIX}s / ${CONFIG.PREFIX}sticker [contain]* — Gambar/video jadi stiker`,
      `• *${CONFIG.PREFIX}toimg* — Reply stiker jadi gambar PNG`,
      `• *${CONFIG.PREFIX}tomp3* — Video jadi audio MP3`,
      "",
      "*Downloader*",
      `• *${CONFIG.PREFIX}tt <link>* — Download video TikTok`,
      `• *${CONFIG.PREFIX}ig <link>* — Download Reels/video Instagram`,
      `• *${CONFIG.PREFIX}yt <link>* — Download video YouTube`,
      `• *${CONFIG.PREFIX}ytmp3 <link>* — Download audio MP3 YouTube`,
      "",
      "*Utilitas*",
      `• *${CONFIG.PREFIX}ping* — Cek respon bot`,
    ].join("\n");

    await sock.sendMessage(jid, { text }, { quoted: msg });
  },

  async ping(sock, msg, jid) {
    const start = Date.now();
    const sent = await sock.sendMessage(
      jid,
      { text: "Pong..." },
      { quoted: msg },
    );
    const ms = Date.now() - start;
    await sock.sendMessage(jid, { text: `Pong! *${ms} ms*`, edit: sent.key });
  },

  async s(sock, msg, jid, args) {
    const media = getTargetMedia(msg);
    if (!media || !["image", "video"].includes(media.type)) {
      return sock.sendMessage(
        jid,
        { text: `Kirim atau reply gambar/video dengan *${CONFIG.PREFIX}s*` },
        { quoted: msg },
      );
    }

    const contain = args.includes("contain");
    const durArg = args.find((a) => /^\d+$/.test(a));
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
    const media = getTargetMedia(msg);
    if (!media || media.type !== "video") {
      return sock.sendMessage(
        jid,
        {
          text: `Kirim atau reply video dengan *${CONFIG.PREFIX}sa* (contoh: *${CONFIG.PREFIX}sa 5 contain*)`,
        },
        { quoted: msg },
      );
    }

    const contain = args.includes("contain");
    const durArg = args.find((a) => /^\d+$/.test(a));
    const duration = durArg ? Number(durArg) : CONFIG.MAX_VIDEO_SECONDS;

    await sock.sendMessage(
      jid,
      { text: "Memproses stiker..." },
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
        { text: `Reply stiker dengan *${CONFIG.PREFIX}toimg*` },
        { quoted: msg },
      );
    }
    const buffer = await downloadMediaMessage(
      media.raw,
      "buffer",
      {},
      { logger },
    );
    const png = await webpToPng(buffer);
    await sock.sendMessage(jid, { image: png }, { quoted: msg });
  },

  async tomp3(sock, msg, jid) {
    const media = getTargetMedia(msg);
    if (!media || media.type !== "video") {
      return sock.sendMessage(
        jid,
        { text: `Kirim atau reply video dengan *${CONFIG.PREFIX}tomp3*` },
        { quoted: msg },
      );
    }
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
    return handleVideoDownload(sock, msg, jid, args[0], "tiktok", "TikTok");
  },

  async ig(sock, msg, jid, args) {
    return handleVideoDownload(sock, msg, jid, args[0], "ig", "Instagram");
  },

  async yt(sock, msg, jid, args) {
    return handleVideoDownload(sock, msg, jid, args[0], "yt", "YouTube");
  },

  async ytmp3(sock, msg, jid, args) {
    const url = args[0];
    if (!url || !validateUrl(url, "yt")) {
      return sock.sendMessage(
        jid,
        { text: `Contoh: *${CONFIG.PREFIX}ytmp3 https://youtu.be/...*` },
        { quoted: msg },
      );
    }

    await sock.sendMessage(
      jid,
      { text: "Mengunduh audio..." },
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

async function handleVideoDownload(sock, msg, jid, url, platform, label) {
  if (!url || !validateUrl(url, platform)) {
    return sock.sendMessage(
      jid,
      { text: `Link ${label} tidak valid.` },
      { quoted: msg },
    );
  }

  await sock.sendMessage(
    jid,
    { text: `Mengunduh video ${label}...` },
    { quoted: msg },
  );
  const video = await downloadVideo(url);
  await sock.sendMessage(
    jid,
    { video, caption: `Selesai (${label})` },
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
        console.log("Bot WhatsApp tersambung!");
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
          { text: "Bot sedang memproses tugas lain, coba sebentar lagi." },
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
            text: `Gagal menjalankan *${CONFIG.PREFIX}${cmdName}*: ${err.message}`,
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
