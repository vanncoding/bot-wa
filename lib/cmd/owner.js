import fs from "node:fs/promises";
import { CONFIG } from "../../config.js";
import { state, extractTargets } from "../access.js";
import { getDailyLimit, setDailyLimit, resetUsage } from "../limit.js";
import { flushAll } from "../db.js";
import { statsSummary } from "../stats.js";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const BACKUP_FILES = ["access", "groups", "notes", "reminders", "settings", "usage", "stats"];

export const ownerCommands = [
  {
    name: "broadcast",
    aliases: ["bc"],
    section: "Owner",
    role: "owner",
    heavy: true,
    desc: "Kirim pengumuman ke grup dan/atau orang yang punya akses",
    usage: "{p}broadcast grup / user / semua pesan",
    example: "{p}broadcast grup Bot akan maintenance jam 22.00",
    notes: ["Tanpa pilihan = hanya grup", "Dijeda 2,5 detik per tujuan dan dibatasi 60 tujuan per kirim supaya aman"],
    async run({ sock, args, reply, prefix }) {
      const scope = ["grup", "user", "semua"].includes((args[0] || "").toLowerCase()) ? args[0].toLowerCase() : "grup";
      const text = (scope === (args[0] || "").toLowerCase() ? args.slice(1) : args).join(" ").trim();
      if (!text) return reply(`⚠️ Tulis pengumumannya.\nContoh: \`${prefix}broadcast grup Bot maintenance jam 22.00\``);
      const targets = [];
      if (scope !== "user") targets.push(...state.groups);
      if (scope !== "grup") targets.push(...state.users.filter((d) => d.length >= 8 && d.length <= 15).map((d) => `${d}@s.whatsapp.net`));
      const list = targets.slice(0, 60);
      if (!list.length) return reply("Belum ada tujuan di daftar akses.");
      await reply(`📣 Mengirim ke ${list.length} tujuan...`);
      let ok = 0;
      for (const jid of list) {
        try {
          await sock.sendMessage(jid, { text: `📣 *Pengumuman*\n\n${text}` });
          ok++;
        } catch {}
        await sleep(2500);
      }
      await reply(`✅ Terkirim ke ${ok} dari ${list.length} tujuan.${targets.length > 60 ? `\nSisanya ${targets.length - 60} tujuan tidak dikirim (batas 60).` : ""}`);
    },
  },
  {
    name: "setlimit",
    section: "Owner",
    role: "owner",
    desc: "Ubah kuota download harian per orang",
    usage: "{p}setlimit jumlah",
    example: "{p}setlimit 30",
    notes: ["0 = tanpa batas", "{p}setlimit reset → kembali ke nilai di config.js"],
    async run({ args, reply, prefix }) {
      const v = (args[0] || "").toLowerCase();
      if (v === "reset") {
        setDailyLimit(null);
        return reply(`✅ Kuota dikembalikan ke nilai config.js (${CONFIG.DAILY_LIMIT}).`);
      }
      const n = parseInt(v, 10);
      if (!Number.isFinite(n) || n < 0 || n > 10_000) return reply(`Kuota sekarang: *${getDailyLimit()}* per orang per hari.\nGanti: \`${prefix}setlimit 30\``);
      setDailyLimit(n);
      await reply(n === 0 ? "✅ Kuota download sekarang *tanpa batas*." : `✅ Kuota download sekarang *${n}* per orang per hari.`);
    },
  },
  {
    name: "resetlimit",
    section: "Owner",
    role: "owner",
    desc: "Reset pemakaian kuota hari ini",
    usage: "{p}resetlimit nomor / semua",
    example: "{p}resetlimit 08123456789",
    async run({ msg, args, reply }) {
      if ((args[0] || "").toLowerCase() === "semua") {
        resetUsage();
        return reply("✅ Pemakaian kuota semua orang direset.");
      }
      const targets = extractTargets(msg, args);
      if (!targets.length) return reply("⚠️ Tentukan orangnya (nomor, tag, atau reply), atau ketik `semua`.");
      targets.forEach((id) => resetUsage(id));
      await reply(`✅ Pemakaian kuota direset untuk ${targets.length} orang.`);
    },
  },
  {
    name: "backup",
    section: "Owner",
    role: "owner",
    desc: "Kirim cadangan data bot (akses, catatan, pengaturan)",
    usage: "{p}backup",
    example: "{p}backup",
    notes: ["Hanya bisa di chat pribadi, folder auth sengaja tidak ikut"],
    async run({ sock, msg, jid, reply }) {
      if (jid.endsWith("@g.us")) return reply("⚠️ Gunakan perintah ini di chat pribadi dengan bot.");
      flushAll();
      let sent = 0;
      for (const name of BACKUP_FILES) {
        try {
          const buffer = await fs.readFile(`data/${name}.json`);
          await sock.sendMessage(jid, { document: buffer, mimetype: "application/json", fileName: `${name}.json` }, { quoted: msg });
          sent++;
        } catch {}
      }
      if (!sent) await reply("Belum ada data untuk dicadangkan.");
    },
  },
  {
    name: "restart",
    section: "Owner",
    role: "owner",
    desc: "Mulai ulang bot",
    usage: "{p}restart",
    example: "{p}restart",
    notes: ["Hanya jalan kalau bot dijalankan dengan ./start.sh"],
    async run({ reply }) {
      if (process.env.BOT_LOOP !== "1") {
        return reply("⚠️ Bot tidak dijalankan lewat `./start.sh`, jadi tidak bisa menyala lagi otomatis. Jalankan dengan `./start.sh` dulu.");
      }
      await reply("🔄 Bot dimulai ulang, tunggu beberapa detik...");
      setTimeout(() => process.exit(1), 800);
    },
  },
  {
    name: "join",
    section: "Owner",
    role: "owner",
    desc: "Masukkan bot ke grup lewat link undangan",
    usage: "{p}join link-grup",
    example: "{p}join https://chat.whatsapp.com/xxxx",
    notes: ["Setelah masuk, beri akses grup itu dengan {p}addgrup di dalam grupnya"],
    async run({ sock, args, reply, prefix }) {
      const code = (args.join(" ").match(/chat\.whatsapp\.com\/([A-Za-z0-9]{10,})/) || [])[1];
      if (!code) return reply(`⚠️ Contoh: \`${prefix}join https://chat.whatsapp.com/xxxx\``);
      const id = await sock.groupAcceptInvite(code);
      await reply(`✅ Bot masuk ke grup${id ? ` (${id})` : ""}.\nBeri akses dengan \`${prefix}addgrup\` di dalam grup itu.`);
    },
  },
  {
    name: "leave",
    section: "Sistem",
    role: "admin",
    groupOnly: true,
    desc: "Keluarkan bot dari grup ini",
    usage: "{p}leave",
    example: "{p}leave",
    async run({ sock, jid, reply }) {
      await reply("👋 Bot keluar dari grup ini. Sampai jumpa!");
      await sock.groupLeave(jid);
    },
  },
  {
    name: "statistik",
    aliases: ["stats"],
    section: "Sistem",
    role: "admin",
    desc: "Perintah yang paling sering dipakai",
    usage: "{p}statistik",
    example: "{p}statistik",
    async run({ reply, prefix }) {
      const { total, since, ranked } = statsSummary(10);
      await reply(
        [
          "📈 *STATISTIK BOT*",
          `Sejak: ${new Date(since).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}`,
          `Total perintah dijalankan: ${total}`,
          "",
          ...(ranked.length ? ranked.map(([name, n], i) => `${i + 1}. ${prefix}${name} — ${n}x`) : ["Belum ada data."]),
        ].join("\n"),
      );
    },
  },
];
