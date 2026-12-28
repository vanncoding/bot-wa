import { CONFIG } from "../../config.js";
import {
  state,
  isOwnerId,
  extractTargets,
  addUsers,
  delUsers,
  addAdmins,
  delAdmins,
  addBanned,
  delBanned,
  addGroup,
  delGroup,
  setMode,
  setChatFeature,
  setGlobalFlag,
  setMaintenance,
  isAntideleteOn,
  isAntiViewOnceOn,
} from "../access.js";
import { statusText, cleanTemp, formatBytes } from "../system.js";
import { recentMessages } from "../store.js";
import { pickBrowser, deviceProfile, baileysVersion } from "../device.js";
import { contextOf, unwrap, downloadMedia } from "../util.js";
import { getHistory } from "../editHistory.js";

async function groupName(sock, jid) {
  try {
    return (await sock.groupMetadata(jid)).subject;
  } catch {
    return jid;
  }
}

const groupTarget = (jid, args) =>
  jid.endsWith("@g.us") ? jid : args.find((a) => a.endsWith("@g.us")) || null;

const bullets = (ids) => ids.map((id) => `• ${id}`).join("\n");

function autoFeature({ name, aliases, list, flag, isOn, desc, label, notes }) {
  return {
    name,
    aliases,
    section: "Media & Pesan",
    role: "admin",
    desc,
    usage: `{p}${name} on / off`,
    example: `{p}${name} on`,
    notes: [...notes, "Statusnya selalu terlihat di {p}menu, jadi anggota chat tahu fitur ini menyala"],
    async run({ jid, args, prefix, isOwner, reply }) {
      const global = ["semua", "all", "global"].includes((args[0] || "").toLowerCase());
      const value = ((global ? args[1] : args[0]) || "").toLowerCase();
      if (!["on", "off"].includes(value)) {
        return reply(
          [
            `*${name}*`,
            `• Chat ini: *${state[list].includes(jid) ? "aktif" : "mati"}*`,
            `• Semua chat: *${state[flag] ? "aktif" : "mati"}*`,
            "",
            `Ganti: \`${prefix}${name} on\` atau \`${prefix}${name} off\``,
          ].join("\n"),
        );
      }
      const on = value === "on";
      if (global) {
        if (!isOwner) return reply("🔒 Pengaturan untuk semua chat khusus owner.");
        setGlobalFlag(flag, on);
        return reply(
          on
            ? `👁 Fitur *${label}* aktif di *semua chat*. Statusnya terlihat di .menu tiap chat.`
            : `Fitur *${label}* dimatikan untuk semua chat.`,
        );
      }
      setChatFeature(list, jid, on);
      await reply(
        on
          ? `👁 Fitur *${label}* aktif di chat ini.\nℹ️ Mulai sekarang bot menampilkan ulang ${label} di chat ini.`
          : `Fitur *${label}* dimatikan di chat ini.`,
      );
    },
  };
}

const WHO =
  "Cara menentukan orang: ketik nomornya, reply pesannya, tag orangnya, atau kirim kontaknya dengan caption perintah.";

export const adminCommands = [
  {
    name: "addakses",
    section: "Akses",
    role: "admin",
    desc: "Beri akses bot ke satu orang",
    usage: "{p}addakses 08123456789",
    example: "Reply pesan orangnya lalu ketik {p}addakses",
    notes: [WHO],
    async run({ msg, args, prefix, reply }) {
      const targets = extractTargets(msg, args);
      if (!targets.length) {
        return reply(
          [
            "⚠️ *Tentukan orangnya*",
            `• \`${prefix}addakses 6281234567890\``,
            `• reply pesan orangnya lalu \`${prefix}addakses\``,
            `• tag orangnya: \`${prefix}addakses @nama\``,
            `• kirim kontaknya dengan caption \`${prefix}addakses\``,
          ].join("\n"),
        );
      }
      const added = addUsers(targets);
      if (!added.length) return reply("Semua sudah punya akses.");
      await reply(`✅ *Akses diberikan:*\n${bullets(added)}`);
    },
  },
  {
    name: "delakses",
    section: "Akses",
    role: "admin",
    desc: "Cabut akses bot dari satu orang",
    usage: "{p}delakses 08123456789",
    example: "Reply pesan orangnya lalu ketik {p}delakses",
    notes: [WHO],
    async run({ msg, args, prefix, reply }) {
      const targets = extractTargets(msg, args);
      if (!targets.length) return reply(`⚠️ Contoh: \`${prefix}delakses 6281234567890\``);
      const removed = delUsers(targets);
      if (!removed.length) return reply("Nomor itu tidak ada di daftar akses.");
      await reply(`🗑 *Akses dicabut:*\n${bullets(removed)}`);
    },
  },
  {
    name: "addgrup",
    section: "Akses",
    role: "admin",
    desc: "Beri akses bot ke satu grup",
    usage: "{p}addgrup",
    example: "Ketik {p}addgrup di dalam grup yang dituju",
    async run({ sock, jid, args, prefix, reply }) {
      const target = groupTarget(jid, args);
      if (!target) return reply(`⚠️ Jalankan \`${prefix}addgrup\` di dalam grupnya.`);
      const ok = addGroup(target);
      const name = await groupName(sock, target);
      await reply(ok ? `✅ Grup *${name}* sekarang punya akses.` : `Grup *${name}* sudah punya akses.`);
    },
  },
  {
    name: "delgrup",
    section: "Akses",
    role: "admin",
    desc: "Cabut akses bot dari satu grup",
    usage: "{p}delgrup",
    example: "Ketik {p}delgrup di dalam grup yang dituju",
    async run({ sock, jid, args, prefix, reply }) {
      const target = groupTarget(jid, args);
      if (!target) return reply(`⚠️ Jalankan \`${prefix}delgrup\` di dalam grupnya.`);
      const ok = delGroup(target);
      const name = await groupName(sock, target);
      await reply(ok ? `🗑 Akses grup *${name}* dicabut.` : `Grup *${name}* memang belum punya akses.`);
    },
  },
  {
    name: "listakses",
    section: "Akses",
    role: "admin",
    desc: "Lihat daftar akses",
    usage: "{p}listakses",
    example: "{p}listakses",
    async run({ sock, reply }) {
      const groups = [];
      for (const g of state.groups) groups.push(await groupName(sock, g));
      await reply(
        [
          `*Mode:* ${state.mode}`,
          "",
          `*Orang (${state.users.length}):*`,
          ...(state.users.length ? state.users.map((id) => `• ${id}`) : ["-"]),
          "",
          `*Grup (${groups.length}):*`,
          ...(groups.length ? groups.map((n) => `• ${n}`) : ["-"]),
        ].join("\n"),
      );
    },
  },
  {
    name: "ban",
    section: "Blokir",
    role: "admin",
    desc: "Blokir orang dari bot",
    usage: "{p}ban 08123456789",
    example: "Reply pesan orangnya lalu ketik {p}ban",
    notes: [WHO, "Orang yang diblokir tidak dibalas sama sekali, walau mode public"],
    async run({ msg, args, prefix, isOwner, reply }) {
      const targets = extractTargets(msg, args);
      if (!targets.length) return reply(`⚠️ Contoh: \`${prefix}ban 6281234567890\``);
      const safe = targets.filter((id) => !isOwnerId(id) && (isOwner || !state.admins.includes(id)));
      if (!safe.length) return reply("⚠️ Owner dan admin tidak bisa diblokir.");
      const added = addBanned(safe);
      if (!added.length) return reply("Orang itu sudah diblokir.");
      await reply(`🚫 *Diblokir:*\n${bullets(added)}`);
    },
  },
  {
    name: "unban",
    section: "Blokir",
    role: "admin",
    desc: "Buka blokir orang",
    usage: "{p}unban 08123456789",
    example: "{p}unban 08123456789",
    notes: [WHO],
    async run({ msg, args, prefix, reply }) {
      const targets = extractTargets(msg, args);
      if (!targets.length) return reply(`⚠️ Contoh: \`${prefix}unban 6281234567890\``);
      const removed = delBanned(targets);
      if (!removed.length) return reply("Orang itu tidak ada di daftar blokir.");
      await reply(`✅ *Blokir dibuka:*\n${bullets(removed)}`);
    },
  },
  {
    name: "banlist",
    section: "Blokir",
    role: "admin",
    desc: "Lihat daftar orang yang diblokir",
    usage: "{p}banlist",
    example: "{p}banlist",
    async run({ reply }) {
      await reply(
        state.banned.length
          ? `🚫 *Diblokir (${state.banned.length}):*\n${bullets(state.banned)}`
          : "Belum ada yang diblokir.",
      );
    },
  },
  autoFeature({
    name: "antidelete",
    list: "antidelete",
    flag: "antideleteAll",
    isOn: isAntideleteOn,
    desc: "Tampilkan ulang pesan yang dihapus",
    label: "pesan yang dihapus",
    notes: [
      "{p}antidelete on / off → untuk chat ini",
      "{p}antidelete semua on / off → untuk semua chat (khusus owner)",
      "Hanya pesan yang masuk saat bot aktif yang bisa ditampilkan",
    ],
  }),
  autoFeature({
    name: "antiviewonce",
    aliases: ["antivo"],
    list: "antiviewonce",
    flag: "antiviewonceAll",
    isOn: isAntiViewOnceOn,
    desc: "Tampilkan otomatis foto/video sekali-lihat",
    label: "foto/video sekali-lihat",
    notes: [
      "{p}antiviewonce on / off → untuk chat ini",
      "{p}antiviewonce semua on / off → untuk semua chat (khusus owner)",
      "Tidak dijamin berhasil, WhatsApp tidak selalu mengirim media sekali-lihat ke bot",
    ],
  }),
  {
    name: "maintenance",
    aliases: ["perbaikan"],
    section: "Sistem",
    role: "admin",
    desc: "Nyalakan mode perbaikan (bot menolak perintah pengguna)",
    usage: "{p}maintenance on pesan opsional",
    example: "{p}maintenance on Bot sedang update, balik jam 8 malam",
    notes: ["{p}maintenance off → kembali normal", "Admin dan owner tetap bisa memakai bot"],
    async run({ args, prefix, reply }) {
      const value = (args[0] || "").toLowerCase();
      if (!["on", "off"].includes(value)) {
        return reply(
          `Mode perbaikan: *${state.maintenance.on ? "aktif" : "mati"}*\nGanti: \`${prefix}maintenance on\` atau \`${prefix}maintenance off\``,
        );
      }
      const text = args.slice(1).join(" ").trim();
      setMaintenance(value === "on", text);
      await reply(
        value === "on"
          ? `🛠 Mode perbaikan *aktif*.\nPesan untuk pengguna: ${text || "Bot sedang dalam perbaikan, coba lagi nanti."}`
          : "🟢 Mode perbaikan *dimatikan*. Bot kembali normal.",
      );
    },
  },
  {
    name: "vv",
    aliases: ["rvo"],
    section: "Media & Pesan",
    role: "admin",
    heavy: true,
    desc: "Buka foto/video sekali-lihat",
    usage: "{p}vv",
    example: "Reply pesan sekali-lihat lalu ketik {p}vv",
    notes: ["WhatsApp tidak selalu mengirim media sekali-lihat ke bot, jadi tidak dijamin berhasil"],
    async run({ sock, msg, jid, prefix, reply }) {
      const ctx = contextOf(msg);
      if (!ctx?.quotedMessage) {
        return reply(`⚠️ Reply pesan foto/video sekali-lihat dengan \`${prefix}vv\``);
      }
      const cached = ctx.stanzaId ? recentMessages.get(ctx.stanzaId) : null;
      const message = cached?.message || ctx.quotedMessage;
      const inner = unwrap(message);
      const kind = ["imageMessage", "videoMessage", "audioMessage"].find((k) => inner[k]);
      const wrapped = message.viewOnceMessage || message.viewOnceMessageV2 || message.viewOnceMessageV2Extension;
      if (!kind && !wrapped) return reply("⚠️ Pesan itu bukan foto, video, atau audio.");
      if (!kind || !inner[kind].mediaKey) {
        return reply(
          `⚠️ Pesan sekali-lihat ini kosong: WhatsApp tidak mengirim isinya ke perangkat bot (biasanya karena bot tertaut sebagai perangkat desktop).\nCek profil perangkat dengan \`${prefix}device\`, atau lihat README bagian "Foto sekali-lihat tidak muncul".`,
        );
      }

      let buffer;
      try {
        buffer = await downloadMedia(sock, { raw: { key: cached?.key || msg.key, message } });
      } catch {
        return reply(
          "⚠️ Gagal mengambil media. WhatsApp tidak selalu mengirim media sekali-lihat ke perangkat tertaut.",
        );
      }

      const caption = inner[kind].caption || "";
      if (kind === "imageMessage") {
        await sock.sendMessage(jid, { image: buffer, caption: `👁 Foto sekali-lihat\n${caption}`.trim() }, { quoted: msg });
      } else if (kind === "videoMessage") {
        await sock.sendMessage(jid, { video: buffer, caption: `👁 Video sekali-lihat\n${caption}`.trim() }, { quoted: msg });
      } else {
        await sock.sendMessage(
          jid,
          { audio: buffer, mimetype: inner.audioMessage.mimetype || "audio/ogg; codecs=opus", ptt: true },
          { quoted: msg },
        );
      }
    },
  },
  {
    name: "editlog",
    aliases: ["riwayatedit", "cekedit"],
    section: "Media & Pesan",
    role: "admin",
    desc: "Lihat riwayat sebuah pesan yang sudah diedit (dari awal sampai versi terbaru)",
    usage: "{p}editlog",
    example: "Reply pesan yang pernah diedit lalu ketik {p}editlog",
    notes: [
      "Hanya pesan yang masuk SEJAK bot aktif yang bisa dilacak",
      "Maksimal 20 versi terakhir per pesan yang disimpan, dan tersimpan di memori saja (hilang kalau bot di-restart)",
    ],
    async run({ msg, prefix, reply }) {
      const ctx = contextOf(msg);
      if (!ctx?.quotedMessage) {
        return reply(`⚠️ Reply pesan yang mau dicek riwayat editnya dengan \`${prefix}editlog\``);
      }
      const list = ctx.stanzaId ? getHistory(ctx.stanzaId) : null;
      if (!list || list.length < 2) {
        return reply("ℹ️ Pesan ini belum pernah diedit (atau bot belum sempat mencatatnya sejak awal).");
      }
      const lines = list.map((entry, i) => {
        const jam = new Intl.DateTimeFormat("id-ID", {
          timeZone: CONFIG.TIMEZONE,
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(entry.at);
        const label = i === 0 ? "asli" : i === list.length - 1 ? "terbaru" : `edit ke-${i}`;
        return `🕐 ${jam} (${label}) — ${entry.text}`;
      });
      await reply(`📝 *Riwayat edit pesan*\n\n${lines.join("\n")}`);
    },
  },
  {
    name: "device",
    section: "Sistem",
    role: "admin",
    desc: "Lihat profil perangkat bot (desktop atau Android)",
    usage: "{p}device",
    example: "{p}device",
    notes: ["Profil perangkat diatur lewat DEVICE_PROFILE di config.js dan baru berlaku setelah tautkan ulang"],
    async run({ reply }) {
      await reply(
        [
          "🖥 *PERANGKAT BOT*",
          `• Profil: ${deviceProfile()}`,
          `• Browser: ${JSON.stringify(pickBrowser())}`,
          `• Baileys: ${baileysVersion()}`,
          `• Node: ${process.version}`,
        ].join("\n"),
      );
    },
  },
  {
    name: "status",
    section: "Sistem",
    role: "admin",
    desc: "Lihat RAM, uptime, antrean, dan folder temp",
    usage: "{p}status",
    example: "{p}status",
    async run({ queue, reply }) {
      await reply(await statusText({ queueLength: queue.length }));
    },
  },
  {
    name: "clean",
    section: "Sistem",
    role: "admin",
    desc: "Bersihkan file sementara sekarang",
    usage: "{p}clean",
    example: "{p}clean",
    notes: [`Bot juga membersihkan otomatis tiap ${CONFIG.CLEAN_INTERVAL_MIN} menit`],
    async run({ reply }) {
      const { removed, freed } = await cleanTemp(0);
      await reply(`🧹 Dibersihkan: ${removed} file (${formatBytes(freed)}).`);
    },
  },
  {
    name: "addadmin",
    section: "Owner",
    role: "owner",
    desc: "Jadikan seseorang admin bot",
    usage: "{p}addadmin 08123456789",
    example: "Reply pesan orangnya lalu ketik {p}addadmin",
    notes: [WHO, "Admin bisa memakai semua perintah admin kecuali perintah owner"],
    async run({ msg, args, prefix, reply }) {
      const targets = extractTargets(msg, args);
      if (!targets.length) return reply(`⚠️ Contoh: \`${prefix}addadmin 6281234567890\``);
      const added = addAdmins(targets);
      if (!added.length) return reply("Orang itu sudah jadi admin.");
      await reply(`👑 *Admin baru:*\n${bullets(added)}`);
    },
  },
  {
    name: "deladmin",
    section: "Owner",
    role: "owner",
    desc: "Cabut status admin seseorang",
    usage: "{p}deladmin 08123456789",
    example: "{p}deladmin 08123456789",
    notes: [WHO],
    async run({ msg, args, prefix, reply }) {
      const targets = extractTargets(msg, args);
      if (!targets.length) return reply(`⚠️ Contoh: \`${prefix}deladmin 6281234567890\``);
      const removed = delAdmins(targets);
      if (!removed.length) return reply("Orang itu bukan admin.");
      await reply(`🗑 *Admin dicabut:*\n${bullets(removed)}`);
    },
  },
  {
    name: "listadmin",
    section: "Owner",
    role: "owner",
    desc: "Lihat daftar admin",
    usage: "{p}listadmin",
    example: "{p}listadmin",
    async run({ reply }) {
      await reply(
        state.admins.length
          ? `👑 *Admin (${state.admins.length}):*\n${bullets(state.admins)}`
          : "Belum ada admin tambahan.",
      );
    },
  },
  {
    name: "mode",
    section: "Owner",
    role: "owner",
    desc: "Buka bot untuk semua orang atau batasi",
    usage: "{p}mode public / private",
    example: "{p}mode private",
    notes: ["public = semua orang boleh pakai", "private = hanya yang diberi akses"],
    async run({ args, prefix, reply }) {
      const want = (args[0] || "").toLowerCase();
      if (!["public", "private"].includes(want)) {
        return reply(`Mode sekarang: *${state.mode}*\nGanti: \`${prefix}mode public\` atau \`${prefix}mode private\``);
      }
      setMode(want);
      await reply(
        want === "public"
          ? "🌐 Mode *public*: semua orang bisa pakai bot."
          : "🔒 Mode *private*: hanya owner, admin, orang, dan grup yang diberi akses.",
      );
    },
  },
];
