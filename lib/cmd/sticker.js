import { CONFIG } from "../../config.js";
import { mediaToSticker, videoToMp3, webpToPng, addStickerExif } from "../media.js";
import { sendSoundSticker } from "../soundSticker.js";
import { memeSticker, bratSticker } from "../textSticker.js";
import { getTargetMedia, downloadMedia } from "../util.js";

const durationArg = (args) => {
  const hit = args.find((a) => /^\d+$/.test(a));
  return hit ? Number(hit) : CONFIG.MAX_VIDEO_SECONDS;
};

export const stickerCommands = [
  {
    name: "s",
    aliases: ["sticker", "stiker"],
    section: "Stiker",
    heavy: true,
    desc: "Foto atau video jadi stiker",
    usage: "{p}s",
    example: "Kirim foto/video dengan caption {p}s, atau reply medianya lalu ketik {p}s",
    notes: ["{p}s 5 → ambil 5 detik pertama", "{p}s contain → ukuran utuh, tanpa crop"],
    async run({ sock, msg, jid, args, prefix, reply }) {
      const media = getTargetMedia(msg);
      if (!media || !["image", "video"].includes(media.type)) {
        return reply(`⚠️ *Media tidak ditemukan!*\nKirim atau *reply* foto/video dengan perintah \`${prefix}s\``);
      }
      await reply("⏳ *Sedang membuat stiker...*");
      const buffer = await downloadMedia(sock, media);
      const sticker = await mediaToSticker(buffer, {
        isVideo: media.type === "video",
        duration: durationArg(args),
        contain: args.includes("contain"),
      });
      await sock.sendMessage(jid, { sticker }, { quoted: msg });
    },
  },
  {
    name: "sa",
    section: "Stiker",
    heavy: true,
    desc: "Video jadi stiker bersuara",
    usage: "{p}sa",
    example: "Kirim video dengan caption {p}sa, atau reply videonya lalu ketik {p}sa",
    notes: [
      "{p}sa 5 → ambil 5 detik pertama",
      "{p}sa contain → tanpa crop",
      "Kalau suara tidak muncul: {p}sa plain, {p}sa nosc, {p}sa next",
    ],
    async run({ sock, msg, jid, args, prefix, reply }) {
      const media = getTargetMedia(msg);
      if (!media || media.type !== "video") {
        return reply(`⚠️ *Video tidak ditemukan!*\nKirim atau *reply* video dengan perintah \`${prefix}sa\``);
      }
      const options = {
        duration: durationArg(args),
        contain: args.includes("contain"),
        wrap: args.includes("plain") ? "plain" : args.includes("wrapped") ? "wrapped" : undefined,
        sidecar: args.includes("nosc")
          ? "off"
          : args.includes("next")
            ? "next"
            : args.includes("prev")
              ? "prev"
              : undefined,
        forceSeparate: args.includes("separate"),
      };
      await reply("🎵 *Sedang memproses stiker bersuara...*");
      const buffer = await downloadMedia(sock, media);
      const result = await sendSoundSticker(sock, jid, buffer, msg, options);
      if (result.mode === "fallback" && !options.forceSeparate) {
        await reply(
          `⚠️ Stiker bersuara asli gagal dikirim (${result.reason || "tidak diketahui"}), jadi dikirim stiker + VN terpisah.`,
        );
      }
    },
  },
  {
    name: "smeme",
    section: "Stiker",
    heavy: true,
    desc: "Stiker dengan teks meme",
    usage: "{p}smeme teks atas|teks bawah",
    example: "Kirim foto dengan caption {p}smeme kuliah|tidur",
    notes: ["Satu teks saja = tampil di bawah", "Bisa juga reply foto atau video"],
    async run({ sock, msg, jid, args, prefix, reply }) {
      const media = getTargetMedia(msg);
      const raw = args.join(" ").trim();
      if (!media || !["image", "video"].includes(media.type) || !raw) {
        return reply(
          `⚠️ Kirim atau reply foto/video dengan teksnya.\nContoh: \`${prefix}smeme atas|bawah\``,
        );
      }
      const parts = raw.split("|").map((s) => s.trim());
      const top = parts.length > 1 ? parts[0] : "";
      const bottom = parts.length > 1 ? parts[1] : parts[0];
      await reply("⏳ *Sedang membuat stiker meme...*");
      const buffer = await downloadMedia(sock, media);
      const sticker = await memeSticker(buffer, {
        isVideo: media.type === "video",
        top,
        bottom,
        duration: CONFIG.MAX_VIDEO_SECONDS,
      });
      await sock.sendMessage(jid, { sticker }, { quoted: msg });
    },
  },
  {
    name: "brat",
    section: "Stiker",
    heavy: true,
    desc: "Teks jadi stiker gaya brat",
    usage: "{p}brat teks kamu",
    example: "{p}brat halo semuanya",
    notes: ["{p}brat putih teks kamu → latar putih"],
    async run({ sock, msg, jid, args, prefix, reply }) {
      let white = false;
      let words = args;
      if (["putih", "white"].includes((args[0] || "").toLowerCase())) {
        white = true;
        words = args.slice(1);
      }
      const text = words.join(" ").trim();
      if (!text) return reply(`⚠️ Tulis teksnya.\nContoh: \`${prefix}brat halo semuanya\``);
      const sticker = await bratSticker(text, { white });
      await sock.sendMessage(jid, { sticker }, { quoted: msg });
    },
  },
  {
    name: "take",
    aliases: ["wm"],
    section: "Stiker",
    desc: "Ganti nama pack dan author stiker",
    usage: "{p}take nama pack|nama author",
    example: "Reply stiker lalu ketik {p}take Koleksiku|Vann",
    async run({ sock, msg, jid, args, prefix, reply }) {
      const media = getTargetMedia(msg);
      if (!media || media.type !== "sticker") {
        return reply(`⚠️ *Reply stiker* dulu.\nContoh: \`${prefix}take Koleksiku|Vann\``);
      }
      const [pack, author] = args.join(" ").split("|").map((s) => s.trim());
      if (!pack) return reply(`⚠️ Tulis nama pack-nya.\nContoh: \`${prefix}take Koleksiku|Vann\``);
      const buffer = await downloadMedia(sock, media);
      const sticker = await addStickerExif(buffer, pack.slice(0, 60), (author || CONFIG.AUTHOR).slice(0, 60));
      await sock.sendMessage(jid, { sticker }, { quoted: msg });
    },
  },
  {
    name: "toimg",
    section: "Stiker",
    heavy: true,
    desc: "Stiker jadi gambar PNG",
    usage: "{p}toimg",
    example: "Reply stiker lalu ketik {p}toimg",
    async run({ sock, msg, jid, prefix, reply }) {
      const media = getTargetMedia(msg);
      if (!media || media.type !== "sticker") {
        return reply(`⚠️ *Reply stiker* yang mau diubah dengan \`${prefix}toimg\``);
      }
      await reply("🖼 *Mengubah stiker ke gambar...*");
      const buffer = await downloadMedia(sock, media);
      const png = await webpToPng(buffer);
      await sock.sendMessage(jid, { image: png, caption: "✅ *Berhasil diubah ke PNG!*" }, { quoted: msg });
    },
  },
  {
    name: "tomp3",
    section: "Stiker",
    heavy: true,
    desc: "Video jadi audio MP3",
    usage: "{p}tomp3",
    example: "Kirim video dengan caption {p}tomp3, atau reply videonya",
    async run({ sock, msg, jid, prefix, reply }) {
      const media = getTargetMedia(msg);
      if (!media || media.type !== "video") {
        return reply(`⚠️ Kirim atau *reply video* dengan \`${prefix}tomp3\``);
      }
      await reply("🎧 *Mengambil audio MP3 dari video...*");
      const buffer = await downloadMedia(sock, media);
      const mp3 = await videoToMp3(buffer);
      await sock.sendMessage(jid, { audio: mp3, mimetype: "audio/mpeg" }, { quoted: msg });
    },
  },
];
