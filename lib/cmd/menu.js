import { CONFIG } from "../../config.js";
import { getCommands } from "../registry.js";
import { checkQuota } from "../limit.js";
import { state, isAntideleteOn, isAntiViewOnceOn } from "../access.js";
import { fillPrefix } from "../util.js";

const USER_SECTIONS = [
  ["Stiker", "🎨"],
  ["Download", "📥"],
  ["Alat", "🧰"],
  ["Info", "ℹ️"],
];

const ADMIN_SECTIONS = [
  ["Akses", "👥"],
  ["Blokir", "🚫"],
  ["Media & Pesan", "👁"],
  ["Sistem", "🛠"],
  ["Owner", "👑"],
];

const roleOf = (cmd) => cmd.role || "user";

function findCommand(name) {
  const key = name.toLowerCase().replace(/^[.!]/, "");
  return getCommands().find((c) => c.name === key || c.aliases?.includes(key));
}

function block(title, emoji, list, p, withUsage) {
  if (!list.length) return [];
  const lines = [`${emoji} *${title.toUpperCase()}*`];
  for (const c of list) {
    lines.push(`• *${p}${c.name}* — ${c.desc}`);
    if (withUsage) lines.push(`   ↳ ${fillPrefix(c.usage, p)}`);
  }
  lines.push("");
  return lines;
}

function detail(cmd, p) {
  const lines = [`*${p}${cmd.name}* — ${cmd.desc}`, "", `📝 *Cara pakai*\n${fillPrefix(cmd.usage, p)}`];
  if (cmd.example) lines.push("", `💡 *Contoh*\n${fillPrefix(cmd.example, p)}`);
  if (cmd.notes?.length) {
    lines.push("", "ℹ️ *Catatan*", ...cmd.notes.map((n) => `• ${fillPrefix(n, p)}`));
  }
  if (cmd.aliases?.length) {
    lines.push("", `🔁 *Bisa juga:* ${cmd.aliases.map((a) => p + a).join(", ")}`);
  }
  return lines.join("\n");
}

export const menuCommands = [
  {
    name: "menu",
    aliases: ["help", "start"],
    section: "Info",
    desc: "Daftar perintah dan cara pakainya",
    usage: "{p}menu",
    example: "{p}menu play → lihat cara pakai satu perintah",
    async run({ args, msg, jid, prefix: p, name, isAdmin, isOwner, botName, reply }) {
      if (args[0]) {
        const cmd = findCommand(args[0]);
        const role = cmd ? roleOf(cmd) : "user";
        const allowed = role === "user" || (role === "admin" && isAdmin) || (role === "owner" && isOwner);
        if (!cmd || !allowed) {
          return reply(`⚠️ Perintah *${args[0]}* tidak ditemukan.\nKetik \`${p}menu\` untuk melihat daftarnya.`);
        }
        return reply(detail(cmd, p));
      }

      const quota = checkQuota(msg);
      const list = getCommands().filter((c) => roleOf(c) === "user");
      const lines = [
        `╭───「 *${botName}* 」`,
        `│ Halo, *${name}*! 👋`,
        quota.unlimited
          ? "│ 📦 Kuota download: *tanpa batas*"
          : `│ 📦 Kuota download hari ini: *${quota.left}/${quota.limit}*`,
        `│ 💡 Baru pertama? Ketik *${p}panduan*`,
        "╰──────────────────",
        "",
      ];
      for (const [title, emoji] of USER_SECTIONS) {
        lines.push(...block(title, emoji, list.filter((c) => c.section === title), p, false));
      }
      const on = (v) => (v ? "aktif" : "mati");
      lines.push(
        "⚙️ *STATUS DI CHAT INI*",
        `• Bot: ${state.maintenance?.on ? "🛠 sedang perbaikan" : "🟢 aktif"}`,
        `• Tampilkan pesan dihapus: ${on(isAntideleteOn(jid))}`,
        `• Tampilkan foto/video sekali-lihat: ${on(isAntiViewOnceOn(jid))}`,
        "",
      );
      lines.push(`🔎 Cara pakai satu perintah: *${p}menu play*`);
      if (isAdmin) lines.push(`👑 Kamu admin, daftar perintah admin: *${p}menuadmin*`);
      await reply(lines.join("\n"));
    },
  },
  {
    name: "menuadmin",
    aliases: ["adminmenu"],
    section: "Info",
    role: "admin",
    desc: "Daftar perintah admin",
    usage: "{p}menuadmin",
    example: "{p}menuadmin",
    notes: ["Hanya owner dan orang yang diberi akses admin"],
    async run({ prefix: p, isOwner, botName, reply }) {
      const list = getCommands().filter((c) => roleOf(c) !== "user" && c.name !== "menuadmin");
      const lines = [
        `╭───「 *${botName} • ADMIN* 」`,
        "│ Semua perintah admin ada di sini,",
        "│ tidak perlu dihafal 😉",
        "╰──────────────────",
        "",
      ];
      for (const [title, emoji] of ADMIN_SECTIONS) {
        if (title === "Owner" && !isOwner) continue;
        lines.push(...block(title, emoji, list.filter((c) => c.section === title), p, true));
      }
      lines.push(`🔎 Contoh dan catatan tiap perintah: *${p}menu ban*`);
      await reply(lines.join("\n"));
    },
  },
  {
    name: "panduan",
    aliases: ["guide", "cara"],
    section: "Info",
    desc: "Panduan singkat memakai bot",
    usage: "{p}panduan",
    example: "{p}panduan",
    async run({ prefix: p, reply }) {
      await reply(
        fillPrefix(
          [
            "📖 *PANDUAN SINGKAT*",
            "",
            "*1. Bikin stiker*",
            "Kirim foto/video dengan caption *{p}s*. Atau reply media yang sudah ada di chat lalu ketik *{p}s*.",
            "",
            "*2. Stiker bersuara 🔊*",
            "Kirim video yang ada suaranya dengan caption *{p}sa*. Hasilnya stiker dengan tombol speaker.",
            "",
            "*3. Stiker teks*",
            "• *{p}brat halo semua* → stiker gaya brat",
            "• Foto + caption *{p}smeme atas|bawah* → stiker meme",
            "",
            "*4. Download lagu*",
            "*{p}play judul artis*, contoh: *{p}play pamit tulus*. Versi cepat: *!d pamit tulus*.",
            "",
            "*5. Download video*",
            "Salin link TikTok, Instagram, YouTube, Facebook, X, atau Pinterest, lalu ketik *{p}dl link*.",
            "",
            "*6. Alat lain*",
            "• *{p}ocr* → baca teks dari gambar",
            "• *{p}qr teks* → bikin QR code",
            "• *{p}kalkulator 12*(3+4)* → hitung",
            "",
            "*7. Tips*",
            "• Kalau bot sedang sibuk, permintaanmu masuk antrean dan dikerjakan bergantian.",
            "• Download punya kuota harian, cek dengan *{p}limit*.",
            "• Di grup, bot hanya menjawab kalau grupnya sudah diberi akses.",
            "• Lupa cara pakai? Ketik *{p}menu* atau *{p}menu play*.",
          ].join("\n"),
          p,
        ),
      );
    },
  },
];
