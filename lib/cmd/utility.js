import { randomInt, createHash } from "node:crypto";
import { CONFIG } from "../../config.js";
import { senderIds, isOwner, isAdmin, userKey, digits } from "../access.js";
import { checkQuota } from "../limit.js";
import { jsonStore } from "../db.js";
import { convert, unitList } from "../units.js";
import {
  parseDuration,
  formatDurationId,
  addReminder,
  listReminders,
  removeReminder,
} from "../reminders.js";
import { notifyOwner } from "../notify.js";
import { quotedText } from "../util.js";

const notes = jsonStore("notes", { users: {} });

const ZONES = {
  jakarta: "Asia/Jakarta", wib: "Asia/Jakarta", makassar: "Asia/Makassar", wita: "Asia/Makassar",
  jayapura: "Asia/Jayapura", wit: "Asia/Jayapura", tokyo: "Asia/Tokyo", seoul: "Asia/Seoul",
  beijing: "Asia/Shanghai", singapura: "Asia/Singapore", singapore: "Asia/Singapore",
  kualalumpur: "Asia/Kuala_Lumpur", bangkok: "Asia/Bangkok", dubai: "Asia/Dubai",
  mekkah: "Asia/Riyadh", madinah: "Asia/Riyadh", london: "Europe/London", paris: "Europe/Paris",
  berlin: "Europe/Berlin", amsterdam: "Europe/Amsterdam", moskow: "Europe/Moscow",
  istanbul: "Europe/Istanbul", newyork: "America/New_York", losangeles: "America/Los_Angeles",
  sydney: "Australia/Sydney", utc: "UTC",
};

const PASARAN = ["Legi", "Pahing", "Pon", "Wage", "Kliwon"];
const MONTHS_ID = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

export function pasaranOf(y, m, d) {
  const days = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  return PASARAN[(((days + 3) % 5) + 5) % 5];
}

export function parseDate(text) {
  const t = String(text || "").trim();
  let y, m, d;
  let hit = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (hit) [, y, m, d] = hit;
  else if ((hit = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) [, d, m, y] = hit;
  if (!hit) return null;
  [y, m, d] = [y, m, d].map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return { y, m, d };
}

export function ageBetween(birth, today) {
  let years = today.y - birth.y;
  let months = today.m - birth.m;
  let days = today.d - birth.d;
  if (days < 0) {
    months -= 1;
    days += new Date(Date.UTC(today.y, today.m - 1, 0)).getUTCDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years, months, days };
}

function todayParts(zone) {
  const [y, m, d] = new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(new Date()).split("-").map(Number);
  return { y, m, d };
}

function zoneFrom(input) {
  const key = String(input || "").toLowerCase().replace(/[\s_-]/g, "");
  if (ZONES[key]) return ZONES[key];
  if (String(input).includes("/")) {
    try {
      new Intl.DateTimeFormat("id-ID", { timeZone: input });
      return input;
    } catch {}
  }
  return null;
}

const formatZone = (zone) =>
  new Intl.DateTimeFormat("id-ID", {
    timeZone: zone, weekday: "long", day: "numeric", month: "long", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false, timeZoneName: "short",
  }).format(new Date());

export function makePassword(length) {
  const sets = ["abcdefghijkmnopqrstuvwxyz", "ABCDEFGHJKLMNPQRSTUVWXYZ", "23456789", "!@#$%^&*-_+=?"];
  const all = sets.join("");
  for (;;) {
    let out = "";
    for (let i = 0; i < length; i++) out += all[randomInt(all.length)];
    if (sets.every((s) => [...s].some((c) => out.includes(c)))) return out;
  }
}

const textArg = (ctx) => ctx.args.join(" ").trim() || quotedText(ctx.msg);

const lastReport = new Map();

export const utilityCommands = [
  {
    name: "password",
    aliases: ["pass"],
    section: "Alat",
    desc: "Bikin password acak yang kuat",
    usage: "{p}password panjang",
    example: "{p}password 20",
    notes: ["Panjang 8 sampai 64 karakter, bawaan 16", "Jangan pakai ulang password yang dibuat di chat grup"],
    async run({ args, reply }) {
      const length = Math.min(Math.max(parseInt(args[0], 10) || 16, 8), 64);
      await reply(`🔑 Password acak (${length} karakter):\n\`${makePassword(length)}\``);
    },
  },
  {
    name: "base64",
    aliases: ["b64"],
    section: "Alat",
    desc: "Enkode atau dekode Base64",
    usage: "{p}base64 enc teks / {p}base64 dec teks",
    example: "{p}base64 enc halo dunia",
    async run(ctx) {
      const mode = (ctx.args[0] || "").toLowerCase();
      if (!["enc", "dec"].includes(mode)) return ctx.reply(`⚠️ Contoh: \`${ctx.prefix}base64 enc halo\` atau \`${ctx.prefix}base64 dec aGFsbw==\``);
      const text = ctx.args.slice(1).join(" ").trim() || quotedText(ctx.msg);
      if (!text) return ctx.reply("⚠️ Tulis teksnya.");
      if (mode === "enc") return ctx.reply(Buffer.from(text, "utf8").toString("base64"));
      if (!/^[A-Za-z0-9+/=_-]+$/.test(text)) return ctx.reply("⚠️ Itu bukan teks Base64 yang valid.");
      await ctx.reply(Buffer.from(text, "base64").toString("utf8"));
    },
  },
  {
    name: "hash",
    section: "Alat",
    desc: "Hitung hash teks (md5, sha1, sha256, sha512)",
    usage: "{p}hash sha256 teks",
    example: "{p}hash md5 halo",
    async run(ctx) {
      const algo = (ctx.args[0] || "").toLowerCase();
      if (!["md5", "sha1", "sha256", "sha512"].includes(algo)) return ctx.reply(`⚠️ Contoh: \`${ctx.prefix}hash sha256 halo\``);
      const text = ctx.args.slice(1).join(" ").trim() || quotedText(ctx.msg);
      if (!text) return ctx.reply("⚠️ Tulis teksnya.");
      await ctx.reply(`#️⃣ ${algo}\n\`${createHash(algo).update(text).digest("hex")}\``);
    },
  },
  {
    name: "konversi",
    aliases: ["convert"],
    section: "Alat",
    desc: "Konversi satuan (panjang, berat, suhu, data, dan lain-lain)",
    usage: "{p}konversi 10 km mi",
    example: "{p}konversi 100 c f",
    notes: ["Ketik {p}konversi saja untuk melihat daftar satuan"],
    async run(ctx) {
      const tokens = ctx.args.filter((t) => !["ke", "to", "->"].includes(t.toLowerCase()));
      if (!tokens.length) return ctx.reply(`📐 *Satuan yang didukung*\n${unitList().join("\n")}\n\nContoh: \`${ctx.prefix}konversi 10 km mi\``);
      let value = tokens[0];
      let rest = tokens.slice(1);
      const glued = value.match(/^(-?[\d.,]+)([a-zA-Z/]+)$/);
      if (glued) {
        value = glued[1];
        rest = [glued[2], ...rest];
      }
      const num = parseFloat(String(value).replace(",", "."));
      if (!Number.isFinite(num) || rest.length < 2) return ctx.reply(`⚠️ Contoh: \`${ctx.prefix}konversi 10 km mi\``);
      try {
        const result = convert(num, rest[0], rest[1]);
        await ctx.reply(`📐 ${num} ${rest[0]} = *${Number(result.toPrecision(10))} ${rest[1]}*`);
      } catch (err) {
        await ctx.reply(`⚠️ ${err.message}`);
      }
    },
  },
  {
    name: "waktu",
    aliases: ["jam"],
    section: "Cari & Info",
    desc: "Waktu sekarang di kota atau zona waktu tertentu",
    usage: "{p}waktu kota",
    example: "{p}waktu tokyo",
    notes: ["Tanpa kota = WIB, WITA, WIT, dan UTC", "Bisa juga nama zona seperti Asia/Tokyo"],
    async run({ args, reply, prefix }) {
      if (!args.length) {
        return reply(["🕒 *Waktu sekarang*", ...["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura", "UTC"].map(formatZone)].join("\n"));
      }
      const zone = zoneFrom(args.join(" "));
      if (!zone) return reply(`⚠️ Kota tidak dikenal. Coba: jakarta, makassar, jayapura, tokyo, singapore, mekkah, london, newyork, sydney.\nAtau nama zona seperti \`${prefix}waktu Asia/Tokyo\`.`);
      await reply(`🕒 ${formatZone(zone)}\n_${zone}_`);
    },
  },
  {
    name: "tanggal",
    aliases: ["hariini"],
    section: "Cari & Info",
    desc: "Tanggal hari ini lengkap dengan Hijriah dan weton",
    usage: "{p}tanggal",
    example: "{p}tanggal",
    async run({ reply }) {
      const zone = CONFIG.TIMEZONE;
      const now = todayParts(zone);
      const weekday = new Intl.DateTimeFormat("id-ID", { timeZone: zone, weekday: "long" }).format(new Date());
      let hijri = "-";
      try {
        hijri = new Intl.DateTimeFormat("id-ID-u-ca-islamic-umalqura", { timeZone: zone, day: "numeric", month: "long", year: "numeric" }).format(new Date());
      } catch {}
      await reply(
        [
          "📅 *Hari ini*",
          `• Masehi: ${weekday}, ${now.d} ${MONTHS_ID[now.m - 1]} ${now.y}`,
          `• Hijriah: ${hijri}`,
          `• Weton: ${weekday} ${pasaranOf(now.y, now.m, now.d)}`,
        ].join("\n"),
      );
    },
  },
  {
    name: "umur",
    section: "Alat",
    desc: "Hitung umur dan hari ulang tahun berikutnya",
    usage: "{p}umur tanggal-lahir",
    example: "{p}umur 17-05-2001",
    notes: ["Format: dd-mm-yyyy atau yyyy-mm-dd"],
    async run({ args, reply, prefix }) {
      const birth = parseDate(args[0]);
      const today = todayParts(CONFIG.TIMEZONE);
      if (!birth || Date.UTC(birth.y, birth.m - 1, birth.d) > Date.UTC(today.y, today.m - 1, today.d)) {
        return reply(`⚠️ Tanggal lahir tidak valid.\nContoh: \`${prefix}umur 17-05-2001\``);
      }
      const age = ageBetween(birth, today);
      let next = Date.UTC(today.y, birth.m - 1, birth.d);
      if (next < Date.UTC(today.y, today.m - 1, today.d)) next = Date.UTC(today.y + 1, birth.m - 1, birth.d);
      const daysLeft = Math.round((next - Date.UTC(today.y, today.m - 1, today.d)) / 86_400_000);
      const weekday = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", weekday: "long" }).format(new Date(Date.UTC(birth.y, birth.m - 1, birth.d)));
      await reply(
        [
          "🎂 *Umur*",
          `• ${age.years} tahun ${age.months} bulan ${age.days} hari`,
          `• Lahir hari: ${weekday} ${pasaranOf(birth.y, birth.m, birth.d)}`,
          `• Ulang tahun berikutnya: ${daysLeft === 0 ? "hari ini 🎉" : `${daysLeft} hari lagi`}`,
        ].join("\n"),
      );
    },
  },
  {
    name: "bmi",
    section: "Alat",
    desc: "Hitung indeks massa tubuh (perkiraan)",
    usage: "{p}bmi berat(kg) tinggi(cm)",
    example: "{p}bmi 60 170",
    async run({ args, reply, prefix }) {
      const kg = parseFloat(String(args[0]).replace(",", "."));
      let h = parseFloat(String(args[1]).replace(",", "."));
      if (h > 0 && h < 3) h *= 100;
      if (!(kg >= 20 && kg <= 300) || !(h >= 100 && h <= 250)) return reply(`⚠️ Contoh: \`${prefix}bmi 60 170\` (berat kg, tinggi cm).`);
      const m = h / 100;
      const bmi = kg / (m * m);
      const label = bmi < 18.5 ? "kurang" : bmi < 25 ? "normal" : bmi < 30 ? "berlebih" : "obesitas";
      await reply(
        [
          `⚖️ *BMI ${bmi.toFixed(1)}* (${label})`,
          `Rentang berat normal untuk tinggi ${Math.round(h)} cm: ${(18.5 * m * m).toFixed(1)} sampai ${(24.9 * m * m).toFixed(1)} kg.`,
          "_Hanya perkiraan kasar, bukan diagnosis. Konsultasikan ke tenaga kesehatan._",
        ].join("\n"),
      );
    },
  },
  {
    name: "dadu",
    section: "Hiburan",
    desc: "Lempar dadu",
    usage: "{p}dadu jumlah",
    example: "{p}dadu 2",
    async run({ args, reply }) {
      const n = Math.min(Math.max(parseInt(args[0], 10) || 1, 1), 10);
      const rolls = Array.from({ length: n }, () => randomInt(1, 7));
      await reply(`🎲 ${rolls.join(" + ")}${n > 1 ? ` = *${rolls.reduce((a, b) => a + b, 0)}*` : ""}`);
    },
  },
  {
    name: "koin",
    section: "Hiburan",
    desc: "Lempar koin",
    usage: "{p}koin",
    example: "{p}koin",
    async run({ reply }) {
      await reply(`🪙 *${randomInt(2) ? "Angka" : "Gambar"}*`);
    },
  },
  {
    name: "pilih",
    section: "Hiburan",
    desc: "Pilih salah satu secara acak",
    usage: "{p}pilih opsi 1|opsi 2|opsi 3",
    example: "{p}pilih nasi goreng|mie ayam|bakso",
    async run({ args, reply, prefix }) {
      const raw = args.join(" ");
      const options = (raw.includes("|") ? raw.split("|") : raw.split(/\s+atau\s+/i)).map((s) => s.trim()).filter(Boolean);
      if (options.length < 2) return reply(`⚠️ Contoh: \`${prefix}pilih nasi goreng|mie ayam|bakso\``);
      await reply(`🎯 Pilihanku: *${options[randomInt(options.length)]}*`);
    },
  },
  {
    name: "acak",
    section: "Hiburan",
    desc: "Angka acak dalam rentang tertentu",
    usage: "{p}acak min maks",
    example: "{p}acak 1 100",
    async run({ args, reply }) {
      let a = parseInt(args[0], 10);
      let b = parseInt(args[1], 10);
      if (!Number.isFinite(a)) [a, b] = [1, 100];
      else if (!Number.isFinite(b)) [a, b] = [1, a];
      if (a > b) [a, b] = [b, a];
      if (b - a >= 2 ** 40) return reply("⚠️ Rentangnya terlalu besar.");
      await reply(`🔢 *${randomInt(a, b + 1)}* (rentang ${a} sampai ${b})`);
    },
  },
  {
    name: "ingatkan",
    aliases: ["remind", "timer"],
    section: "Catatan",
    desc: "Pasang pengingat",
    usage: "{p}ingatkan durasi pesan",
    example: "{p}ingatkan 30m minum obat",
    notes: ["Durasi: 10m (menit), 2j (jam), 1h (hari), atau gabungan seperti 1j30m", "Maksimal 30 hari dan 20 pengingat aktif per orang"],
    async run({ msg, jid, args, reply, prefix }) {
      let delay = null;
      let used = 0;
      for (let n = Math.min(4, args.length - 1); n >= 1; n--) {
        const parsed = parseDuration(args.slice(0, n).join(""));
        if (parsed) {
          delay = parsed;
          used = n;
          break;
        }
      }
      const text = args.slice(used).join(" ").trim();
      if (!delay || !text) return reply(`⚠️ Contoh: \`${prefix}ingatkan 30m minum obat\``);
      if (delay < 5000 || delay > 30 * 86_400_000) return reply("⚠️ Durasi minimal 5 detik dan maksimal 30 hari.");
      const key = userKey(msg);
      if (listReminders(key).length >= 20) return reply("⚠️ Kamu sudah punya 20 pengingat aktif. Hapus dulu dengan `.hapusingat`.");
      const item = addReminder({ jid, userKey: key, userJid: msg.key.participant || msg.key.remoteJid, text: text.slice(0, 300), delayMs: delay });
      const when = new Intl.DateTimeFormat("id-ID", { timeZone: CONFIG.TIMEZONE, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(item.at));
      await reply(`⏰ Oke, aku ingatkan *${formatDurationId(delay)}* lagi (${when}).\n#${item.id}: ${item.text}`);
    },
  },
  {
    name: "listingat",
    aliases: ["pengingat"],
    section: "Catatan",
    desc: "Lihat pengingat yang aktif",
    usage: "{p}listingat",
    example: "{p}listingat",
    async run({ msg, reply, prefix }) {
      const list = listReminders(userKey(msg));
      if (!list.length) return reply("Kamu belum punya pengingat aktif.");
      await reply(`⏰ *Pengingat aktif*\n${list.map((r) => `#${r.id} (${formatDurationId(r.at - Date.now())} lagi): ${r.text}`).join("\n")}\n\nHapus: \`${prefix}hapusingat nomor\``);
    },
  },
  {
    name: "hapusingat",
    section: "Catatan",
    desc: "Hapus satu pengingat",
    usage: "{p}hapusingat nomor",
    example: "{p}hapusingat 3",
    async run({ msg, args, reply }) {
      const id = parseInt(String(args[0]).replace("#", ""), 10);
      await reply(Number.isFinite(id) && removeReminder(userKey(msg), id) ? `🗑 Pengingat #${id} dihapus.` : "⚠️ Pengingat itu tidak ditemukan. Cek nomornya dengan `.listingat`.");
    },
  },
  {
    name: "catat",
    section: "Catatan",
    desc: "Simpan catatan pribadi",
    usage: "{p}catat isi catatan",
    example: "{p}catat password wifi kos: abc123",
    notes: ["Catatan tersimpan di bot dan hanya bisa dilihat dengan akunmu", "Maksimal 50 catatan"],
    async run(ctx) {
      const text = textArg(ctx);
      if (!text) return ctx.reply(`⚠️ Tulis catatannya.\nContoh: \`${ctx.prefix}catat beli galon\``);
      const list = (notes.data.users[userKey(ctx.msg)] ||= []);
      if (list.length >= 50) return ctx.reply("⚠️ Catatanmu sudah 50. Hapus dulu dengan `.hapuscatatan`.");
      list.push({ t: text.slice(0, 500), at: Date.now() });
      notes.save();
      await ctx.reply(`📝 Catatan #${list.length} disimpan.`);
    },
  },
  {
    name: "catatan",
    aliases: ["notes"],
    section: "Catatan",
    desc: "Lihat semua catatanmu",
    usage: "{p}catatan",
    example: "{p}catatan",
    async run({ msg, reply, prefix }) {
      const list = notes.data.users[userKey(msg)] || [];
      if (!list.length) return reply(`Kamu belum punya catatan. Mulai dengan \`${prefix}catat isi catatan\`.`);
      await reply(`📒 *Catatanmu (${list.length})*\n${list.map((n, i) => `${i + 1}. ${n.t}`).join("\n")}\n\nHapus: \`${prefix}hapuscatatan nomor\``);
    },
  },
  {
    name: "hapuscatatan",
    section: "Catatan",
    desc: "Hapus catatan",
    usage: "{p}hapuscatatan nomor / semua",
    example: "{p}hapuscatatan 2",
    async run({ msg, args, reply }) {
      const key = userKey(msg);
      const list = notes.data.users[key] || [];
      const v = (args[0] || "").toLowerCase();
      if (v === "semua") {
        notes.data.users[key] = [];
        notes.save();
        return reply("🗑 Semua catatan dihapus.");
      }
      const n = parseInt(v, 10);
      if (!(n >= 1 && n <= list.length)) return reply("⚠️ Nomor catatan tidak ada. Lihat daftar dengan `.catatan`.");
      list.splice(n - 1, 1);
      notes.save();
      await reply(`🗑 Catatan #${n} dihapus.`);
    },
  },
  {
    name: "profil",
    aliases: ["me"],
    section: "Info",
    desc: "Profil dan statusmu di bot ini",
    usage: "{p}profil",
    example: "{p}profil",
    async run({ msg, name, reply }) {
      const q = checkQuota(msg);
      const role = isOwner(msg) ? "Owner" : isAdmin(msg) ? "Admin bot" : "Pengguna";
      await reply(
        [
          `👤 *${name}*`,
          `• Peran: ${role}`,
          `• ID: ${senderIds(msg).join(", ") || "-"}`,
          `• Kuota download: ${q.unlimited ? "tanpa batas" : `${q.left}/${q.limit} tersisa hari ini`}`,
          `• Catatan: ${(notes.data.users[userKey(msg)] || []).length}`,
          `• Pengingat aktif: ${listReminders(userKey(msg)).length}`,
        ].join("\n"),
      );
    },
  },
  {
    name: "owner",
    aliases: ["creator"],
    section: "Info",
    desc: "Kontak pemilik bot",
    usage: "{p}owner",
    example: "{p}owner",
    async run({ sock, msg, jid, reply, botName }) {
      const number = (CONFIG.OWNER || []).map(digits).find((d) => d.length >= 8);
      if (!number) return reply("Kontak owner belum diatur.");
      const name = CONFIG.OWNER_NAME || "Owner";
      const vcard = `BEGIN:VCARD\nVERSION:3.0\nFN:${name}\nORG:${botName}\nTEL;type=CELL;type=VOICE;waid=${number}:+${number}\nEND:VCARD`;
      await sock.sendMessage(jid, { contacts: { displayName: name, contacts: [{ vcard }] } }, { quoted: msg });
    },
  },
  {
    name: "lapor",
    aliases: ["report", "saran"],
    section: "Info",
    desc: "Kirim laporan, saran, atau masalah ke owner",
    usage: "{p}lapor pesan",
    example: "{p}lapor .play kadang gagal untuk lagu panjang",
    notes: ["Satu laporan per menit"],
    async run(ctx) {
      const text = ctx.args.join(" ").trim();
      if (!text) return ctx.reply(`⚠️ Tulis laporannya.\nContoh: \`${ctx.prefix}lapor .play kadang gagal\``);
      const key = userKey(ctx.msg);
      if (Date.now() - (lastReport.get(key) || 0) < 60_000) return ctx.reply("⏳ Tunggu semenit sebelum mengirim laporan lagi.");
      lastReport.set(key, Date.now());
      await notifyOwner(`📩 *Laporan dari ${ctx.name}*\nID: ${senderIds(ctx.msg).join(", ")}\nChat: ${ctx.jid}\n\n${text.slice(0, 800)}`);
      await ctx.reply("✅ Laporanmu sudah diteruskan ke owner. Terima kasih!");
    },
  },
];
