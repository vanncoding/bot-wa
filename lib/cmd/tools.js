import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import QRCode from "qrcode";
import { ensureTempDir, tempPath, cleanupFiles } from "../media.js";
import { senderIds, isOwner, hasAccess, isAdmin } from "../access.js";
import { calculate, formatNumber } from "../calc.js";
import { checkQuota } from "../limit.js";
import { getTargetMedia, downloadMedia } from "../util.js";

const execFileAsync = promisify(execFile);

async function runTesseract(file) {
  for (const lang of ["ind+eng", "eng"]) {
    try {
      const { stdout } = await execFileAsync("tesseract", [file, "stdout", "-l", lang], {
        timeout: 90_000,
        maxBuffer: 5 * 1024 * 1024,
      });
      return stdout.trim();
    } catch (err) {
      if (err.code === "ENOENT") {
        throw new Error("Tesseract belum terpasang. Jalankan: pkg install tesseract");
      }
      if (lang === "eng") throw new Error("Gagal membaca teks dari gambar.");
    }
  }
}

export const toolCommands = [
  {
    name: "ocr",
    section: "Alat",
    heavy: true,
    desc: "Baca teks dari gambar",
    usage: "{p}ocr",
    example: "Kirim gambar dengan caption {p}ocr, atau reply gambarnya",
    async run({ sock, msg, jid, prefix, reply }) {
      const media = getTargetMedia(msg);
      if (!media || media.type !== "image") {
        return reply(`⚠️ Kirim atau *reply gambar* dengan \`${prefix}ocr\``);
      }
      await reply("🔎 *Membaca teks dari gambar...*");
      const buffer = await downloadMedia(sock, media);
      await ensureTempDir();
      const file = tempPath("png");
      try {
        await fs.writeFile(file, buffer);
        const text = await runTesseract(file);
        if (!text) return reply("Tidak ada teks yang terbaca di gambar ini.");
        await sock.sendMessage(jid, { text: text.slice(0, 3500) }, { quoted: msg });
      } finally {
        await cleanupFiles(file);
      }
    },
  },
  {
    name: "qr",
    section: "Alat",
    desc: "Bikin QR code dari teks atau link",
    usage: "{p}qr teks atau link",
    example: "{p}qr https://github.com",
    async run({ sock, msg, jid, args, prefix, reply }) {
      const text = args.join(" ").trim();
      if (!text) return reply(`⚠️ Tulis teks atau link-nya.\nContoh: \`${prefix}qr https://github.com\``);
      if (text.length > 1000) return reply("Teks terlalu panjang (maks 1000 karakter).");
      const image = await QRCode.toBuffer(text, { width: 512, margin: 2 });
      await sock.sendMessage(jid, { image, caption: "✅ QR code siap" }, { quoted: msg });
    },
  },
  {
    name: "kalkulator",
    aliases: ["calc", "hitung"],
    section: "Alat",
    desc: "Hitung ekspresi matematika",
    usage: "{p}kalkulator hitungan",
    example: "{p}kalkulator 12*(3+4)",
    notes: ["Operator: + - * / ^ % dan kurung", "Contoh persen: 200*10%"],
    async run({ args, prefix, reply }) {
      const expr = args.join(" ").trim();
      if (!expr) return reply(`⚠️ Tulis hitungannya.\nContoh: \`${prefix}kalkulator 12*(3+4)\``);
      try {
        await reply(`🧮 ${expr}\n= *${formatNumber(calculate(expr))}*`);
      } catch (err) {
        await reply(`⚠️ ${err.message}`);
      }
    },
  },
  {
    name: "limit",
    section: "Info",
    desc: "Cek sisa kuota download hari ini",
    usage: "{p}limit",
    example: "{p}limit",
    async run({ msg, reply }) {
      const q = checkQuota(msg);
      await reply(
        q.unlimited
          ? "♾ Kuota download kamu *tanpa batas*."
          : `📦 Sisa kuota download hari ini: *${q.left}/${q.limit}*`,
      );
    },
  },
  {
    name: "ping",
    section: "Info",
    desc: "Cek bot masih hidup",
    usage: "{p}ping",
    example: "{p}ping",
    async run({ sock, msg, jid, reply, botName }) {
      const start = Date.now();
      const sent = await reply("📡 *Mengukur respon...*");
      const ms = Date.now() - start;
      await sock.sendMessage(jid, {
        text: `⚡ *${botName}*\n• Status: *Online*\n• Kecepatan: *${ms} ms*`,
        edit: sent.key,
      });
    },
  },
  {
    name: "id",
    section: "Info",
    open: true,
    desc: "Lihat ID dan status akses kamu",
    usage: "{p}id",
    example: "{p}id",
    async run({ msg, jid, reply }) {
      const ids = senderIds(msg);
      await reply(
        [
          `*ID kamu:* ${ids.length ? ids.join(", ") : "-"}`,
          `*Chat:* ${jid}`,
          `*Owner:* ${isOwner(msg) ? "ya" : "bukan"}`,
          `*Admin:* ${isAdmin(msg) ? "ya" : "bukan"}`,
          `*Akses:* ${hasAccess(msg) ? "ada" : "belum"}`,
        ].join("\n"),
      );
    },
  },
];
