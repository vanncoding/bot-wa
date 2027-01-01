import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} from "@whiskeysockets/baileys";
import pino from "pino";
import qrcode from "qrcode-terminal";
import readline from "node:readline";
import { CONFIG } from "./config.js";
import { ensureTempDir } from "./lib/media.js";
import { JobQueue } from "./lib/queue.js";
import { setCommands } from "./lib/registry.js";
import { recentMessages, remember } from "./lib/store.js";
import { cleanTemp, startCleaner } from "./lib/system.js";
import { extractText, getTargetMedia, downloadMedia } from "./lib/util.js";
import { pickBrowser } from "./lib/device.js";
import { handleRevoke, handleViewOnce } from "./lib/antidelete.js";
import { recordOriginal, recordEdit, handleEditNotification } from "./lib/editHistory.js";
import { handleAntiLink } from "./lib/antilink.js";
import { handleParticipants } from "./lib/welcome.js";
import { getMeta, isGroupAdminMsg, isBotAdmin } from "./lib/groups.js";
import { countCommand } from "./lib/stats.js";
import { startReminderLoop } from "./lib/reminders.js";
import {
  setSock,
  getSock,
  markOpen,
  markDown,
  installProcessHooks,
  startMonitors,
} from "./lib/notify.js";
import {
  state as accessState,
  hasAccess,
  isOwner,
  isAdmin,
  isBanned,
  userKey,
  notifyNoAccess,
} from "./lib/access.js";
import { stickerCommands } from "./lib/cmd/sticker.js";
import { downloadCommands } from "./lib/cmd/download.js";
import { toolCommands } from "./lib/cmd/tools.js";
import { adminCommands } from "./lib/cmd/admin.js";
import { menuCommands } from "./lib/cmd/menu.js";
import { groupCommands } from "./lib/cmd/group.js";
import { utilityCommands } from "./lib/cmd/utility.js";
import { onlineCommands } from "./lib/cmd/online.js";
import { mediaCommands } from "./lib/cmd/mediacmd.js";
import { ownerCommands } from "./lib/cmd/owner.js";
import { aiCommands } from "./lib/cmd/ai.js";
import { handleAiAutoReply } from "./lib/aiReply.js";

const logger = pino({ level: "silent" });

const commandList = [
  ...menuCommands,
  ...stickerCommands,
  ...mediaCommands,
  ...downloadCommands,
  ...onlineCommands,
  ...toolCommands,
  ...utilityCommands,
  ...groupCommands,
  ...adminCommands,
  ...ownerCommands,
  ...aiCommands,
];
setCommands(commandList);

const commandTable = new Map();
for (const cmd of commandList) {
  for (const key of [cmd.name, ...(cmd.aliases || [])]) {
    if (commandTable.has(key)) console.warn(`[peringatan] nama perintah ganda: ${key}`);
    commandTable.set(key, cmd);
  }
}

const queue = new JobQueue({
  max: CONFIG.QUEUE_MAX,
  perUser: CONFIG.USER_QUEUE_MAX,
});

const handledIds = new Set();
const sentCache = new Map();
const maintenanceNotified = new Map();
const floodLog = new Map();
const floodMuted = new Map();
const BOOT_TS = Math.floor(Date.now() / 1000);
let reconnectTimer = null;

function rememberSent(id, message) {
  if (!id || !message) return;
  sentCache.set(id, message);
  if (sentCache.size > 300) sentCache.delete(sentCache.keys().next().value);
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("Proses terlalu lama, dibatalkan.")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function msgTime(ts) {
  if (ts == null) return 0;
  if (typeof ts === "number") return ts;
  if (typeof ts.toNumber === "function") return ts.toNumber();
  return Number(ts.low ?? ts) || 0;
}

// Cuma dipakai buat debug fitur editlog (lihat DEBUG_EDIT_LOG di config.js).
// Dibuat aman dari Buffer/BigInt/circular supaya JSON.stringify tidak error.
function safeStringify(obj, limit = 6000) {
  const seen = new WeakSet();
  let json;
  try {
    json = JSON.stringify(
      obj,
      (_key, val) => {
        if (Buffer.isBuffer(val)) return `<Buffer ${val.length}B>`;
        if (val instanceof Uint8Array) return `<Uint8Array ${val.length}B>`;
        if (typeof val === "bigint") return val.toString();
        if (val && typeof val === "object") {
          if (seen.has(val)) return "[Circular]";
          seen.add(val);
        }
        return val;
      },
      2,
    );
  } catch (err) {
    return `(gagal di-stringify: ${err.message})`;
  }
  return json.length > limit ? `${json.slice(0, limit)}...(terpotong)` : json;
}

function askQuestion(prompt) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) =>
    rl.question(prompt, (ans) => {
      rl.close();
      resolve(ans.trim());
    }),
  );
}

function floodCheck(msg) {
  if (isAdmin(msg)) return "ok";
  const key = userKey(msg);
  const now = Date.now();
  if ((floodMuted.get(key) || 0) > now) return "muted";
  const windowMs = (CONFIG.FLOOD_WINDOW_SEC ?? 10) * 1000;
  const list = (floodLog.get(key) || []).filter((t) => now - t < windowMs);
  list.push(now);
  floodLog.set(key, list);
  if (list.length > (CONFIG.FLOOD_MAX ?? 6)) {
    floodMuted.set(key, now + (CONFIG.FLOOD_MUTE_SEC ?? 60) * 1000);
    floodLog.delete(key);
    return "warn";
  }
  return "ok";
}

function makeContext(sock, msg, cmd, args, meta, media) {
  const jid = msg.key.remoteJid;
  return {
    sock,
    msg,
    jid,
    args,
    meta,
    media,
    cmd: cmd.name,
    queue,
    prefix: CONFIG.PREFIX,
    botName: CONFIG.BOT_NAME,
    name: msg.pushName || "kawan",
    isOwner: isOwner(msg),
    isAdmin: isAdmin(msg),
    reply: (text) => sock.sendMessage(jid, { text }, { quoted: msg }),
  };
}

async function execute(cmd, ctx) {
  if (CONFIG.AUTO_TYPING !== false) ctx.sock.sendPresenceUpdate("composing", ctx.jid).catch(() => {});
  countCommand(cmd.name);
  try {
    await withTimeout(cmd.run(ctx), CONFIG.JOB_TIMEOUT_SEC * 1000);
  } catch (err) {
    console.error(`[ERROR ${cmd.name}]`, err);
    await ctx
      .reply(`❌ *Gagal menjalankan \`${CONFIG.PREFIX}${cmd.name}\`*\n_${err.message}_`)
      .catch(() => {});
  }
}

async function handleMessage(sock, msg) {
  if (!msg.message || msg.key.remoteJid === "status@broadcast") return;

  const msgId = msg.key?.id;
  if (msgId) {
    if (handledIds.has(msgId)) return;
    handledIds.add(msgId);
    if (handledIds.size > 1000) handledIds.delete(handledIds.values().next().value);
  }

  const sentAt = msgTime(msg.messageTimestamp);
  const now = Math.floor(Date.now() / 1000);
  if (sentAt && (sentAt < BOOT_TS - 15 || now - sentAt > 180)) return;

  remember(msg);
  recordOriginal(msg);

  if (CONFIG.DEBUG_EDIT_LOG && msg.message?.protocolMessage) {
    console.log("\n=== DEBUG protocolMessage (dari messages.upsert) ===");
    console.log("type:", msg.message.protocolMessage.type);
    console.log(safeStringify(msg.message.protocolMessage));
    console.log("=== akhir DEBUG protocolMessage ===\n");
  }

  if (await handleRevoke(sock, msg)) return;
  if (handleEditNotification(msg)) return;
  await handleViewOnce(sock, msg).catch((err) => console.error("[viewonce]", err));
  if (await handleAntiLink(sock, msg).catch((err) => console.error("[antilink]", err))) return;

  const text = extractText(msg);
  const prefix = CONFIG.PREFIXES.find((p) => text.startsWith(p));
  if (!prefix) {
    // Bukan perintah bot -- kalau AI auto-reply sedang dinyalakan owner
    // (lihat .aion, sengaja tidak ada di .menu), ini jalur yang menjawab
    // chat pribadi dari orang lain menggantikan owner.
    await handleAiAutoReply(sock, msg, text).catch((err) => console.error("[aiReply]", err));
    return;
  }

  // Penting: args dipecah HANYA oleh spasi/tab ([ \t]+), BUKAN \s+ (yang juga
  // mencakup baris baru). Kalau pakai \s+, teks multi-baris seperti isi
  // .broadcast atau .setwelcome bakal ikut "diratakan" jadi satu baris saat
  // nanti disambung lagi pakai args.join(" ") -- baris barunya hilang.
  const afterPrefix = text.slice(prefix.length);
  const cmdMatch = afterPrefix.match(/^[ \t]*(\S+)/);
  const rawCmd = cmdMatch ? cmdMatch[1] : "";
  const restText = afterPrefix.slice(cmdMatch ? cmdMatch[0].length : 0).replace(/^[ \t]+/, "");
  const args = restText ? restText.split(/[ \t]+/).filter(Boolean) : [];
  const cmd = commandTable.get((rawCmd || "").toLowerCase());
  if (!cmd) return;

  if (isBanned(msg)) return;

  const jid = msg.key.remoteJid;
  const inGroup = jid.endsWith("@g.us");
  const say = (t) => sock.sendMessage(jid, { text: t }, { quoted: msg });

  if (!cmd.open && !hasAccess(msg)) {
    await notifyNoAccess(sock, msg, jid);
    return;
  }

  if (accessState.maintenance?.on && !cmd.open && !isAdmin(msg)) {
    if (Date.now() - (maintenanceNotified.get(jid) || 0) > 5 * 60_000) {
      maintenanceNotified.set(jid, Date.now());
      await say(`🛠 ${accessState.maintenance.text || "Bot sedang dalam perbaikan, coba lagi nanti."}`);
    }
    return;
  }

  const flood = floodCheck(msg);
  if (flood === "muted") return;
  if (flood === "warn") {
    await say(`🚦 Pelan-pelan ya, terlalu banyak perintah sekaligus. Coba lagi ${CONFIG.FLOOD_MUTE_SEC ?? 60} detik lagi.`);
    return;
  }

  const role = cmd.role || "user";
  if (role === "owner" && !isOwner(msg)) return void (await say("🔒 Perintah ini khusus owner."));
  if (role === "admin" && !isAdmin(msg)) return void (await say("🔒 Perintah ini khusus admin."));

  if (cmd.groupOnly && !inGroup) return void (await say("⚠️ Perintah ini hanya bisa dipakai di dalam grup."));

  let meta = null;
  if (cmd.groupOnly) {
    try {
      meta = await getMeta(sock, jid);
    } catch {
      return void (await say("⚠️ Gagal membaca data grup, coba lagi sebentar lagi."));
    }
    if (role === "groupadmin" && !isAdmin(msg) && !isGroupAdminMsg(meta, msg)) {
      return void (await say("🔒 Perintah ini khusus admin grup."));
    }
    if (cmd.needBotAdmin && !isBotAdmin(sock, meta)) {
      return void (await say("⚠️ Jadikan bot sebagai admin grup dulu supaya perintah ini bisa jalan."));
    }
  }

  // Ambil bytes media SEKARANG (sebelum antre), supaya kalau perintah ini
  // menunggu giliran lama, medianya tidak keburu kedaluwarsa di server WA.
  // Pengecekan "media cocok atau tidak" tetap jadi urusan masing-masing
  // perintah lewat ctx.media (null kalau memang tidak ada media).
  let media = null;
  if (cmd.usesMedia) {
    const found = getTargetMedia(msg);
    if (found) {
      try {
        const buffer = await downloadMedia(sock, found);
        media = { type: found.type, buffer };
      } catch (err) {
        console.error(`[media ${cmd.name}]`, err);
        await say(
          "⚠️ Gagal mengambil medianya (mungkin sudah kedaluwarsa atau koneksi WhatsApp terputus). Kirim ulang medianya, ya.",
        );
        return;
      }
    }
  }

  const ctx = makeContext(sock, msg, cmd, args, meta, media);

  if (!cmd.heavy) {
    await execute(cmd, ctx);
    return;
  }

  const result = queue.add(userKey(msg), () => execute(cmd, ctx));
  if (!result.ok) {
    await ctx.reply(
      result.reason === "user"
        ? `⏳ Kamu masih punya ${CONFIG.USER_QUEUE_MAX} permintaan yang belum selesai. Tunggu salah satunya selesai dulu ya.`
        : `⏳ Antrean sedang penuh (maks ${CONFIG.QUEUE_MAX}). Coba lagi beberapa saat lagi.`,
    );
    return;
  }
  if (result.position > 0) {
    await ctx.reply(`⏳ Permintaanmu masuk antrean, posisi ke-${result.position + 1}. Mohon tunggu giliran ya.`);
  }
}

async function startBot(savedPhone = null) {
  const { state, saveCreds } = await useMultiFileAuthState("./auth");
  const { version } = await fetchLatestBaileysVersion();

  let cleanPhone = savedPhone;
  if (CONFIG.USE_PAIRING_CODE && !state.creds.registered && !cleanPhone) {
    const phone = await askQuestion("Masukkan nomor WA bot (format 628xxx): ");
    cleanPhone = phone.replace(/[^0-9]/g, "");
  }

  const browser = pickBrowser();
  console.log(`Profil perangkat: ${CONFIG.DEVICE_PROFILE || "ubuntu"} ${JSON.stringify(browser)}`);

  const sock = makeWASocket({
    version,
    auth: state,
    logger,
    browser,
    printQRInTerminal: false,
    getMessage: async (key) =>
      sentCache.get(key.id) || recentMessages.get(key.id)?.message || undefined,
  });

  setSock(sock);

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

  sock.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
    if (qr && CONFIG.USE_PAIRING_CODE && !state.creds.registered && !pairingRequested) {
      pairingRequested = true;
      try {
        const code = await sock.requestPairingCode(cleanPhone);
        const formatted = code?.match(/.{1,4}/g)?.join("-") || code;
        console.log(`\nPairing Code: ${formatted}`);
        console.log("Buka WA > Perangkat Tertaut > Tautkan dengan nomor telepon.\n");
      } catch (err) {
        console.error("Gagal meminta pairing code:", err.message);
      }
    }

    if (qr && !CONFIG.USE_PAIRING_CODE) qrcode.generate(qr, { small: true });

    if (connection === "open") {
      console.log(`${CONFIG.BOT_NAME} tersambung!`);
      markOpen().catch((err) => console.error("[notify]", err));
    }

    if (connection === "close") {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
      console.log(`Koneksi terputus (code: ${statusCode}). Reconnect: ${shouldReconnect}`);
      markDown();

      if (statusCode === DisconnectReason.connectionReplaced) {
        console.log("Sesi dipakai di tempat lain. Pastikan hanya ada 1 bot yang jalan.");
        return;
      }
      if (shouldReconnect) {
        try {
          sock.ev.removeAllListeners("messages.upsert");
          sock.ev.removeAllListeners("messages.update");
          sock.ev.removeAllListeners("group-participants.update");
        } catch {}
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(() => startBot(cleanPhone), 2000);
      }
    }
  });

  sock.ev.on("group-participants.update", (update) => {
    handleParticipants(sock, update).catch((err) => console.error("[welcome]", err));
  });

  // WhatsApp mengabarkan pesan yang diedit lewat event ini (bukan lewat
  // messages.upsert). update.message berisi isi BARU-nya; unwrap() di
  // editHistory.js sudah otomatis mengurai kalau ternyata dibungkus
  // sebagai { editedMessage: { message: ... } }.
  sock.ev.on("messages.update", (updates) => {
    if (CONFIG.DEBUG_EDIT_LOG) {
      console.log("\n=== DEBUG messages.update ===");
      console.log(safeStringify(updates));
      console.log("=== akhir DEBUG messages.update ===\n");
    }
    for (const { key, update } of updates) {
      if (update?.message) {
        try {
          recordEdit(key.id, update.message, Date.now());
        } catch (err) {
          console.error("[editHistory]", err);
        }
      }
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages) {
      try {
        await handleMessage(sock, msg);
      } catch (err) {
        console.error("[handleMessage]", err);
      }
    }
  });
}

await ensureTempDir();
await cleanTemp(0);
startCleaner();
installProcessHooks();
startMonitors();
startReminderLoop(getSock);
startBot();
