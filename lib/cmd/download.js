import { CONFIG } from "../../config.js";
import {
  downloadVideo,
  downloadAudio,
  searchAndDownloadAudio,
} from "../downloader.js";
import { detectPlatform, findUrl, PLATFORM_LABEL } from "../links.js";
import { checkQuota, useQuota } from "../limit.js";
import { quotedText, formatDuration } from "../util.js";
import { compressVideo } from "../mediatools.js";
import { formatBytes } from "../system.js";

async function guard(ctx) {
  const q = checkQuota(ctx.msg);
  if (q.ok) return true;
  await ctx.reply(
    `⛔ *Limit download harian habis* (${q.limit}/${q.limit}).\nKuota di-reset setiap hari. Coba lagi besok ya.`,
  );
  return false;
}

async function sendFromUrl(ctx, url, platform) {
  const label = PLATFORM_LABEL[platform];
  if (!(await guard(ctx))) return;

  if (platform === "sc") {
    await ctx.reply(`🎧 *Mengunduh audio ${label}, tunggu sebentar...*`);
    const audio = await downloadAudio(url);
    await ctx.sock.sendMessage(ctx.jid, { audio, mimetype: "audio/mpeg" }, { quoted: ctx.msg });
  } else {
    await ctx.reply(`📥 *Mengunduh video ${label}, tunggu sebentar...*`);
    const video = await downloadVideo(url);
    await ctx.sock.sendMessage(
      ctx.jid,
      { video, caption: `✅ *Selesai!* Video ${label} — _${CONFIG.BOT_NAME}_` },
      { quoted: ctx.msg },
    );
  }
  useQuota(ctx.msg);
}

const urlFrom = (ctx) => findUrl(ctx.args.join(" ")) || findUrl(quotedText(ctx.msg));

export const downloadCommands = [
  {
    name: "play",
    aliases: ["d", "lagu"],
    section: "Download",
    heavy: true,
    desc: "Cari lagu dan kirim sebagai MP3",
    usage: "{p}play judul artis",
    example: "{p}play pamit tulus",
    notes: [`Maksimal durasi ${CONFIG.MAX_PLAY_MINUTES} menit`, "Bisa juga pakai {p}d atau !d"],
    async run(ctx) {
      const query = ctx.args.join(" ").trim();
      if (!query) {
        return ctx.reply(`⚠️ Tulis judul lagunya.\nContoh: \`${ctx.prefix}play pamit tulus\``);
      }
      if (!(await guard(ctx))) return;
      await ctx.reply(`🔎 *Mencari lagu:* ${query}\n_Mohon tunggu, sedang diunduh..._`);
      const song = await searchAndDownloadAudio(query);
      await ctx.sock.sendMessage(
        ctx.jid,
        { text: `🎵 *${song.title}*\n👤 ${song.uploader}\n⏱ ${formatDuration(song.duration)}` },
        { quoted: ctx.msg },
      );
      await ctx.sock.sendMessage(
        ctx.jid,
        {
          audio: song.buffer,
          mimetype: "audio/mpeg",
          fileName: `${song.title.replace(/[\\/:*?"<>|]/g, "").slice(0, 80)}.mp3`,
        },
        { quoted: ctx.msg },
      );
      useQuota(ctx.msg);
    },
  },
  {
    name: "dl",
    aliases: ["download"],
    section: "Download",
    heavy: true,
    desc: "Download otomatis dari link",
    usage: "{p}dl link",
    example: "{p}dl https://vt.tiktok.com/xxxx",
    notes: [`Mendukung: ${Object.values(PLATFORM_LABEL).join(", ")}`],
    async run(ctx) {
      const url = urlFrom(ctx);
      if (!url) {
        return ctx.reply(
          `⚠️ Tempel linknya setelah perintah.\nContoh: \`${ctx.prefix}dl https://vt.tiktok.com/xxxx\``,
        );
      }
      const platform = detectPlatform(url);
      if (!platform) {
        return ctx.reply(
          `⚠️ Link tidak didukung.\nYang bisa: ${Object.values(PLATFORM_LABEL).join(", ")}.`,
        );
      }
      await sendFromUrl(ctx, url, platform);
    },
  },
  {
    name: "dlc",
    aliases: ["dlkompres", "dlcompress"],
    section: "Download",
    heavy: true,
    desc: "Download video lalu otomatis dikompres (ukuran kecil, kualitas tetap enak dilihat)",
    usage: "{p}dlc link",
    example: "{p}dlc https://vt.tiktok.com/xxxx",
    notes: [
      "Sama seperti {p}dl, tapi hasilnya dikompres otomatis",
      "Khusus video (bukan link SoundCloud/audio)",
      "Pakai kuota download yang sama seperti {p}dl",
    ],
    async run(ctx) {
      const url = urlFrom(ctx);
      if (!url) {
        return ctx.reply(
          `⚠️ Tempel linknya setelah perintah.\nContoh: \`${ctx.prefix}dlc https://vt.tiktok.com/xxxx\``,
        );
      }
      const platform = detectPlatform(url);
      if (!platform) {
        return ctx.reply(
          `⚠️ Link tidak didukung.\nYang bisa: ${Object.values(PLATFORM_LABEL).join(", ")}.`,
        );
      }
      if (platform === "sc") {
        return ctx.reply(
          `⚠️ \`${ctx.prefix}dlc\` khusus video. Untuk audio SoundCloud pakai \`${ctx.prefix}dl\` saja ya.`,
        );
      }
      const label = PLATFORM_LABEL[platform];
      if (!(await guard(ctx))) return;
      await ctx.reply(`📥 *Mengunduh video ${label}, tunggu sebentar...*`);
      const original = await downloadVideo(url);
      await ctx.reply("🗜 *Mengompres video...*");
      const compressed = await compressVideo(original, "sedang");
      const saved = Math.max(0, Math.round((1 - compressed.length / original.length) * 100));
      await ctx.sock.sendMessage(
        ctx.jid,
        {
          video: compressed,
          caption:
            `✅ *Selesai!* Video ${label} (terkompres)\n` +
            `🗜 ${formatBytes(original.length)} → ${formatBytes(compressed.length)} (hemat ${saved}%)\n` +
            `_${CONFIG.BOT_NAME}_`,
        },
        { quoted: ctx.msg },
      );
      useQuota(ctx.msg);
    },
  },
];
