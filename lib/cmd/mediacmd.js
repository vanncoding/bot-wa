import { getTargetMedia, downloadMedia } from "../util.js";
import {
  toVoiceNote,
  audioEffect,
  AUDIO_EFFECTS,
  toGifVideo,
  compressVideo,
  compressImage,
  COMPRESS_LEVELS,
  trimMedia,
  rotateMedia,
  ROTATE_MODES,
  imageFilter,
  IMAGE_FILTERS,
  toJpeg,
} from "../mediatools.js";
import { jpegToPdf } from "../pdf.js";
import { formatBytes } from "../system.js";

export function parseTime(input) {
  const parts = String(input || "").trim().split(":");
  if (!parts.length || parts.length > 3 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) return null;
  return parts.reduce((total, p) => total * 60 + parseFloat(p), 0);
}

const pick = (msg, types) => {
  const media = getTargetMedia(msg);
  return media && types.includes(media.type) ? media : null;
};

export const mediaCommands = [
  {
    name: "vn",
    aliases: ["tovn"],
    section: "Media",
    heavy: true,
    desc: "Ubah audio atau video jadi voice note",
    usage: "{p}vn",
    example: "Reply audio atau video lalu ketik {p}vn",
    async run({ sock, msg, jid, prefix, reply }) {
      const media = pick(msg, ["audio", "video"]);
      if (!media) return reply(`⚠️ *Reply audio atau video* dengan \`${prefix}vn\``);
      const voice = await toVoiceNote(await downloadMedia(sock, media));
      await sock.sendMessage(jid, { audio: voice, mimetype: "audio/ogg; codecs=opus", ptt: true }, { quoted: msg });
    },
  },
  {
    name: "efek",
    aliases: ["fx"],
    section: "Media",
    heavy: true,
    desc: "Beri efek pada audio",
    usage: "{p}efek nama-efek",
    example: "Reply audio lalu ketik {p}efek bass",
    notes: Object.entries(AUDIO_EFFECTS).map(([k, v]) => `${k} → ${v.desc}`),
    async run({ sock, msg, jid, args, prefix, reply }) {
      const name = (args[0] || "").toLowerCase();
      if (!AUDIO_EFFECTS[name]) {
        return reply(`🎚 *Efek audio*\n${Object.entries(AUDIO_EFFECTS).map(([k, v]) => `• ${k}: ${v.desc}`).join("\n")}\n\nContoh: reply audio lalu \`${prefix}efek bass\``);
      }
      const media = pick(msg, ["audio", "video"]);
      if (!media) return reply(`⚠️ *Reply audio atau video* dengan \`${prefix}efek ${name}\``);
      const out = await audioEffect(await downloadMedia(sock, media), name);
      await sock.sendMessage(jid, { audio: out, mimetype: "audio/mpeg" }, { quoted: msg });
    },
  },
  {
    name: "gif",
    aliases: ["togif"],
    section: "Media",
    heavy: true,
    desc: "Ubah video jadi GIF yang berputar otomatis",
    usage: "{p}gif",
    example: "Kirim video dengan caption {p}gif, atau reply videonya",
    notes: ["Maksimal 15 detik pertama, tanpa suara"],
    async run({ sock, msg, jid, prefix, reply }) {
      const media = pick(msg, ["video"]);
      if (!media) return reply(`⚠️ Kirim atau *reply video* dengan \`${prefix}gif\``);
      const out = await toGifVideo(await downloadMedia(sock, media));
      await sock.sendMessage(jid, { video: out, gifPlayback: true, mimetype: "video/mp4" }, { quoted: msg });
    },
  },
  {
    name: "kompres",
    aliases: ["compress"],
    section: "Media",
    heavy: true,
    desc: "Perkecil ukuran video atau foto",
    usage: "{p}kompres rendah / sedang / tinggi",
    example: "Reply video lalu ketik {p}kompres rendah",
    notes: ["rendah = file paling kecil, tinggi = kualitas paling bagus", "Bawaan: sedang"],
    async run({ sock, msg, jid, args, prefix, reply }) {
      const media = pick(msg, ["video", "image"]);
      if (!media) return reply(`⚠️ Kirim atau *reply video/foto* dengan \`${prefix}kompres\``);
      const level = COMPRESS_LEVELS.includes((args[0] || "").toLowerCase()) ? args[0].toLowerCase() : "sedang";
      await reply(`🗜 *Mengompres (${level})...*`);
      const input = await downloadMedia(sock, media);
      const isVideo = media.type === "video";
      const out = isVideo ? await compressVideo(input, level) : await compressImage(input, level);
      const saved = Math.max(0, Math.round((1 - out.length / input.length) * 100));
      const caption = `🗜 ${formatBytes(input.length)} → ${formatBytes(out.length)} (hemat ${saved}%)`;
      await sock.sendMessage(jid, isVideo ? { video: out, caption } : { image: out, caption }, { quoted: msg });
    },
  },
  {
    name: "potong",
    aliases: ["trim", "cut"],
    section: "Media",
    heavy: true,
    desc: "Potong video atau audio",
    usage: "{p}potong mulai selesai",
    example: "Reply video lalu ketik {p}potong 0:10 0:30",
    notes: ["Format waktu: detik (90) atau menit:detik (1:30)", "Satu angka saja = ambil dari awal sampai detik itu", "Maksimal hasil 3 menit"],
    async run({ sock, msg, jid, args, prefix, reply }) {
      const media = pick(msg, ["video", "audio"]);
      if (!media) return reply(`⚠️ *Reply video atau audio* dengan \`${prefix}potong 0:10 0:30\``);
      const a = parseTime(args[0]);
      const b = args[1] === undefined ? null : parseTime(args[1]);
      const [start, end] = b === null ? [0, a] : [a, b];
      if (a === null || end === null || (args[1] !== undefined && b === null) || end <= start) {
        return reply(`⚠️ Waktu tidak valid.\nContoh: \`${prefix}potong 0:10 0:30\``);
      }
      if (end - start > 180) return reply("⚠️ Hasil potongan maksimal 3 menit.");
      const out = await trimMedia(await downloadMedia(sock, media), start, end, media.type === "audio" ? "audio" : "video");
      await sock.sendMessage(jid, media.type === "audio" ? { audio: out, mimetype: "audio/mpeg" } : { video: out, mimetype: "video/mp4" }, { quoted: msg });
    },
  },
  {
    name: "rotate",
    aliases: ["putar"],
    section: "Media",
    heavy: true,
    desc: "Putar atau balik foto/video",
    usage: "{p}rotate 90 / 180 / 270 / h / v",
    example: "Reply foto lalu ketik {p}rotate 90",
    notes: ["90, 180, 270 = putar searah jarum jam", "h = cermin kiri-kanan, v = cermin atas-bawah"],
    async run({ sock, msg, jid, args, prefix, reply }) {
      const mode = (args[0] || "").toLowerCase();
      if (!ROTATE_MODES[mode]) return reply(`⚠️ Contoh: \`${prefix}rotate 90\`, \`${prefix}rotate h\` (cermin).`);
      const media = pick(msg, ["image", "video"]);
      if (!media) return reply(`⚠️ Kirim atau *reply foto/video* dengan \`${prefix}rotate ${mode}\``);
      const isVideo = media.type === "video";
      const out = await rotateMedia(await downloadMedia(sock, media), mode, isVideo);
      await sock.sendMessage(jid, isVideo ? { video: out } : { image: out }, { quoted: msg });
    },
  },
  {
    name: "filter",
    section: "Media",
    heavy: true,
    desc: "Beri filter pada foto",
    usage: "{p}filter nama-filter",
    example: "Reply foto lalu ketik {p}filter sepia",
    notes: Object.entries(IMAGE_FILTERS).map(([k, v]) => `${k} → ${v.desc}`),
    async run({ sock, msg, jid, args, prefix, reply }) {
      const name = (args[0] || "").toLowerCase();
      if (!IMAGE_FILTERS[name]) {
        return reply(`🎨 *Filter foto*\n${Object.entries(IMAGE_FILTERS).map(([k, v]) => `• ${k}: ${v.desc}`).join("\n")}\n\nContoh: reply foto lalu \`${prefix}filter sepia\``);
      }
      const media = pick(msg, ["image"]);
      if (!media) return reply(`⚠️ Kirim atau *reply foto* dengan \`${prefix}filter ${name}\``);
      const out = await imageFilter(await downloadMedia(sock, media), name);
      await sock.sendMessage(jid, { image: out, caption: `🎨 Filter ${name}` }, { quoted: msg });
    },
  },
  {
    name: "topdf",
    aliases: ["pdf"],
    section: "Media",
    heavy: true,
    desc: "Ubah foto jadi file PDF",
    usage: "{p}topdf",
    example: "Kirim foto dengan caption {p}topdf, atau reply fotonya",
    notes: ["Satu foto jadi satu halaman A4"],
    async run({ sock, msg, jid, prefix, reply }) {
      const media = pick(msg, ["image"]);
      if (!media) return reply(`⚠️ Kirim atau *reply foto* dengan \`${prefix}topdf\``);
      const jpeg = await toJpeg(await downloadMedia(sock, media));
      await sock.sendMessage(jid, { document: jpegToPdf(jpeg), mimetype: "application/pdf", fileName: "dokumen.pdf" }, { quoted: msg });
    },
  },
];
