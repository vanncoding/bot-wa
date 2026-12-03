import { CONFIG } from "../../config.js";
import {
  downloadVideo,
  downloadAudio,
  searchAndDownloadAudio,
} from "../downloader.js";
import { detectPlatform, findUrl, PLATFORM_LABEL } from "../links.js";
import { checkQuota, useQuota } from "../limit.js";
import { quotedText, formatDuration } from "../util.js";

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

function platformCommand(name, platform, example) {
  const label = PLATFORM_LABEL[platform];
  return {
    name,
    section: "Download",
    heavy: true,
    desc: `Video ${label} dari link`,
    usage: `{p}${name} link`,
    example,
    async run(ctx) {
      const url = urlFrom(ctx);
      if (!url || detectPlatform(url) !== platform) {
        return ctx.reply(`⚠️ *Link ${label} tidak valid!*\nContoh: \`${ctx.prefix}${name} <tempel link ${label}>\``);
      }
      await sendFromUrl(ctx, url, platform);
    },
  };
}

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
    notes: ["Mendukung TikTok, Instagram, YouTube, Facebook, X, Pinterest, SoundCloud"],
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
  platformCommand("tt", "tiktok", "{p}tt https://vt.tiktok.com/xxxx"),
  platformCommand("ig", "ig", "{p}ig https://www.instagram.com/reel/xxxx"),
  platformCommand("yt", "yt", "{p}yt https://youtu.be/xxxx"),
  {
    name: "ytmp3",
    section: "Download",
    heavy: true,
    desc: "Audio MP3 dari link YouTube",
    usage: "{p}ytmp3 link",
    example: "{p}ytmp3 https://youtu.be/xxxx",
    async run(ctx) {
      const url = urlFrom(ctx);
      if (!url || detectPlatform(url) !== "yt") {
        return ctx.reply(`⚠️ *Link YouTube tidak valid!*\nContoh: \`${ctx.prefix}ytmp3 https://youtu.be/xxxxx\``);
      }
      if (!(await guard(ctx))) return;
      await ctx.reply("🎧 *Mengunduh audio YouTube, tunggu sebentar...*");
      const audio = await downloadAudio(url);
      await ctx.sock.sendMessage(ctx.jid, { audio, mimetype: "audio/mpeg" }, { quoted: ctx.msg });
      useQuota(ctx.msg);
    },
  },
];
