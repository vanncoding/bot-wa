import { CONFIG } from "../../config.js";
import { getCommands } from "../registry.js";
import { checkQuota } from "../limit.js";
import { state, isAntideleteOn, isAntiViewOnceOn } from "../access.js";
import { fillPrefix } from "../util.js";

const USER_SECTIONS = [
  ["Stiker", "🎨"],
  ["Media", "🎞"],
  ["Download", "📥"],
  ["Cari & Info", "🔎"],
  ["Alat", "🧰"],
  ["Catatan", "📒"],
  ["Hiburan", "🎲"],
  ["Grup", "👥"],
  ["Info", "ℹ️"],
];

const ADMIN_SECTIONS = [
  ["Akses", "🔐"],
  ["Blokir", "🚫"],
  ["Media & Pesan", "👁"],
  ["Sistem", "🛠"],
  ["Owner", "👑"],
];

const roleOf = (cmd) => cmd.role || "user";
const slug = (text) => String(text).toLowerCase().replace(/[^a-z]/g, "");

function findCommand(name) {
  const key = String(name).toLowerCase().replace(/^[.!]/, "");
  return getCommands().find((c) => c.name === key || c.aliases?.includes(key));
}

function findSection(arg) {
  const key = slug(arg);
  if (!key) return null;
  const all = [...USER_SECTIONS, ...ADMIN_SECTIONS];
  return all.find(([title]) => slug(title) === key) || all.find(([title]) => slug(title).startsWith(key)) || null;
}

function detail(cmd, p) {
  const lines = [`*${p}${cmd.name}* — ${cmd.desc}`, "", `📝 *Cara pakai*\n${fillPrefix(cmd.usage, p)}`];
  if (cmd.example) lines.push("", `💡 *Contoh*\n${fillPrefix(cmd.example, p)}`);
  if (cmd.notes?.length) lines.push("", "ℹ️ *Catatan*", ...cmd.notes.map((n) => `• ${fillPrefix(n, p)}`));
  if (cmd.aliases?.length) lines.push("", `🔁 *Bisa juga:* ${cmd.aliases.map((a) => p + a).join(", ")}`);
  if (roleOf(cmd) === "groupadmin") lines.push("", "👥 _Khusus admin grup, dipakai di dalam grup._");
  if (roleOf(cmd) === "admin") lines.push("", "🔒 _Khusus admin bot._");
  if (roleOf(cmd) === "owner") lines.push("", "👑 _Khusus owner._");
  return lines.join("\n");
}

const TOP_END = "╰━━━━━━━━━━━━━━━━━━━━━━";
const BOX_END = "╰──────────────────────";

const header = (title, lines) => [`╭━━━「 *${title}* 」━━━`, ...lines.map((l) => `│ ${l}`), TOP_END, ""];

function box(title, emoji, list, p) {
  return [
    `╭─「 *${emoji} ${title.toUpperCase()}* 」`,
    ...list.map((c) => `│ ▸ \`${fillPrefix(c.usage, p)}\` — ${c.desc}`),
    BOX_END,
    "",
  ];
}

export const menuCommands = [
  {
    name: "menu",
    aliases: ["help", "start"],
    section: "Info",
    desc: "Daftar perintah dan cara pakainya",
    usage: "{p}menu",
    example: "{p}menu media → isi satu kategori, {p}menu play → cara pakai satu perintah",
    async run({ args, msg, jid, prefix: p, name, isAdmin, isOwner, botName, reply }) {
      const visible = (c) => {
        if (c.hidden) return false;
        const role = roleOf(c);
        return role === "user" || role === "groupadmin" || (role === "admin" && isAdmin) || (role === "owner" && isOwner);
      };

      if (args[0]) {
        const sec = findSection(args[0]);
        const exact = sec && slug(sec[0]) === slug(args[0]);
        const cmd = findCommand(args[0]);
        if (cmd && visible(cmd) && !exact) return reply(detail(cmd, p));
        if (sec) {
          const isAdminSection = ADMIN_SECTIONS.some(([t]) => t === sec[0]);
          if (isAdminSection && !isAdmin) return reply(`🔒 Kategori itu khusus admin. Ketik \`${p}menu\` untuk melihat daftar umum.`);
          const list = getCommands().filter((c) => c.section === sec[0] && visible(c) && roleOf(c) !== "groupadmin");
          const lines = [...box(sec[0], sec[1], list, p)];
          lines.push(`🔎 Cara pakai satu perintah: *${p}menu ${list[0]?.name || "play"}*`);
          if (sec[0] === "Grup") lines.push(`👥 Perintah admin grup: *${p}menugrup*`);
          return reply(lines.join("\n"));
        }
        return reply(`⚠️ "${args[0]}" tidak ditemukan.\nKetik \`${p}menu\` untuk melihat daftar perintah.`);
      }

      const quota = checkQuota(msg);
      const userCmds = getCommands().filter((c) => roleOf(c) === "user");
      const on = (v) => (v ? "aktif" : "mati");
      const lines = [
        ...header(botName, [
          `Halo, *${name}*! 👋`,
          "Pilih perintah di bawah",
          "untuk mulai menggunakan bot.",
          quota.unlimited ? "📦 Kuota download: *tanpa batas*" : `📦 Kuota download hari ini: *${quota.left}/${quota.limit}*`,
        ]),
      ];
      for (const [title, emoji] of USER_SECTIONS) {
        const list = userCmds.filter((c) => c.section === title);
        if (list.length) lines.push(...box(title, emoji, list, p));
      }
      lines.push(
        "╭─「 *⚙️ STATUS DI CHAT INI* 」",
        `│ ▸ Bot: ${state.maintenance?.on ? "🛠 sedang perbaikan" : "🟢 aktif"}`,
        `│ ▸ Tampilkan pesan dihapus: ${on(isAntideleteOn(jid))}`,
        `│ ▸ Tampilkan foto/video sekali-lihat: ${on(isAntiViewOnceOn(jid))}`,
        BOX_END,
        "",
        "╭─「 *📖 CARA PAKAI* 」",
        "│ *1. Bikin Stiker*",
        `│ Kirim foto/video pakai caption \`${p}s\``,
        `│ atau \`${p}sa\`, bisa juga *reply* media`,
        "│ yang sudah ada di chat.",
        "│",
        "│ *2. Opsi Tambahan Stiker*",
        `│ • \`${p}sa 5\` → potong 5 detik pertama`,
        `│ • \`${p}sa contain\` → ukuran utuh (no crop)`,
        `│ • \`${p}sa 5 contain\` → gabung keduanya`,
        `│ _(Maksimal durasi ${CONFIG.MAX_VIDEO_SECONDS} detik)_`,
        "│",
        "│ *3. Download Lagu / Video*",
        `│ Lagu: \`${p}play judul artis\``,
        `│ Video: \`${p}dl <link>\``,
        "│",
        "│ *4. Detail satu perintah*",
        `│ Ketik \`${p}menu play\` atau \`${p}menu media\``,
        `│ Panduan lengkap: \`${p}panduan\``,
        BOX_END,
      );
      const extra = [];
      if (jid.endsWith("@g.us")) extra.push(`👥 Admin grup: *${p}menugrup*`);
      if (isAdmin) extra.push(`👑 Kamu admin bot: *${p}menuadmin*`);
      if (extra.length) lines.push("", ...extra);
      await reply(lines.join("\n"));
    },
  },
  {
    name: "menugrup",
    aliases: ["groupmenu"],
    section: "Info",
    desc: "Daftar perintah untuk admin grup",
    usage: "{p}menugrup",
    example: "{p}menugrup",
    notes: ["Dipakai oleh admin grup di dalam grup", "Bot harus jadi admin grup untuk kick, promote, demote, tutup grup, dan anti-link"],
    async run({ prefix: p, botName, reply }) {
      const list = getCommands().filter((c) => roleOf(c) === "groupadmin");
      await reply(
        [
          ...header(`${botName} • ADMIN GRUP`, ["Perintah ini hanya bisa dipakai", "admin grup, di dalam grup."]),
          ...box("Kelola grup", "👥", list, p),
          "╭─「 *ℹ️ CATATAN* 」",
          "│ • Bot harus jadi admin grup untuk",
          `│   \`${p}kick\`, \`${p}promote\`, \`${p}demote\`,`,
          `│   \`${p}grup\`, \`${p}linkgrup\`, dan \`${p}antilink\``,
          "│ • Tentukan orang: tag, reply, atau nomor",
          `│ • Contoh dan catatan: \`${p}menu tagall\``,
          BOX_END,
        ].join("\n"),
      );
    },
  },
  {
    name: "menuadmin",
    aliases: ["adminmenu"],
    section: "Info",
    role: "admin",
    desc: "Daftar perintah admin bot",
    usage: "{p}menuadmin",
    example: "{p}menuadmin",
    notes: ["Hanya owner dan orang yang diberi akses admin"],
    async run({ prefix: p, isOwner, botName, reply }) {
      const list = getCommands().filter((c) => (roleOf(c) === "admin" || roleOf(c) === "owner") && c.name !== "menuadmin" && !c.hidden);
      const lines = [...header(`${botName} • ADMIN`, ["Semua perintah admin ada di sini,", "tidak perlu dihafal 😉"])];
      for (const [title, emoji] of ADMIN_SECTIONS) {
        if (title === "Owner" && !isOwner) continue;
        const items = list.filter((c) => c.section === title);
        if (items.length) lines.push(...box(title, emoji, items, p));
      }
      lines.push(
        "╭─「 *ℹ️ CATATAN* 」",
        "│ Tentukan orang: ketik nomor, reply,",
        "│ tag, atau kirim kontaknya.",
        `│ Contoh dan catatan: \`${p}menu ban\``,
        BOX_END,
      );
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
            "*1. Stiker*",
            "• Foto/video + caption *{p}s* → stiker",
            "• Video + caption *{p}sa* → stiker bersuara 🔊",
            "• *{p}brat halo* → stiker teks, foto + *{p}smeme atas|bawah* → stiker meme",
            "",
            "*2. Download*",
            "• *{p}play judul artis* → lagu MP3 (cepat: *!d judul artis*)",
            "• *{p}dl link* → video dari TikTok, IG, YouTube, FB, X, Pinterest",
            "",
            "*3. Edit media* (reply medianya)",
            "• *{p}vn* jadi voice note, *{p}efek bass*, *{p}gif*, *{p}kompres*, *{p}potong 0:10 0:30*, *{p}rotate 90*, *{p}filter sepia*, *{p}topdf*",
            "",
            "*4. Cari info*",
            "• *{p}cuaca depok*, *{p}sholat depok*, *{p}kurs 100 usd idr*, *{p}translate en halo*, *{p}wiki topik*",
            "",
            "*5. Pengingat dan catatan*",
            "• *{p}ingatkan 30m minum obat*, *{p}listingat*",
            "• *{p}catat isi*, *{p}catatan*",
            "",
            "*6. Alat harian*",
            "• *{p}kalkulator*, *{p}konversi 10 km mi*, *{p}umur 17-05-2001*, *{p}password*, *{p}qr teks*, *{p}ocr*",
            "",
            "*7. Tips*",
            "• Reply media dulu, baru ketik perintahnya.",
            "• Kalau bot sedang sibuk, permintaanmu masuk antrean.",
            "• Download punya kuota harian: *{p}limit*.",
            "• Lupa cara pakai? *{p}menu* lalu *{p}menu nama-perintah*.",
          ].join("\n"),
          p,
        ),
      );
    },
  },
];
