import { CONFIG } from "../../config.js";
import {
  downloadVideo,
  downloadAudio,
  searchAndDownloadAudio,
  downloadAudioWithInfo,
} from "../downloader.js";
import { detectPlatform, findUrl, PLATFORM_LABEL } from "../links.js";
import { spotifyTrackQuery } from "../spotify.js";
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

  if (platform === "spotify") {
    return ctx.reply(`⚠️ Link Spotify khusus lagu, pakai \`${ctx.prefix}dmp3\` ya, bukan \`${ctx.prefix}${ctx.cmd}\`.`);
  }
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

async function sendSong(ctx, song) {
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
    notes: [
      `Maksimal durasi ${CONFIG.MAX_PLAY_MINUTES} menit`,
      "Bisa juga pakai {p}d atau !d",
      "Punya link YouTube/Spotify? Pakai {p}dmp3",
    ],
    async run(ctx) {
      const query = ctx.args.join(" ").trim();
      if (!query) {
        return ctx.reply(`⚠️ Tulis judul lagunya.\nContoh: \`${ctx.prefix}play pamit tulus\``);
      }
      if (!(await guard(ctx))) return;
      await ctx.reply(`🔎 *Mencari lagu:* ${query}\n_Mohon tunggu, sedang diunduh..._`);
      const song = await searchAndDownloadAudio(query);
      await sendSong(ctx, song);
    },
  },
  {
    name: "dmp3",
    aliases: ["downlagu", "spotify"],
    section: "Download",
    heavy: true,
    desc: "Download lagu dari link YouTube/YouTube Music/Spotify, atau dari judulnya",
    usage: "{p}dmp3 link atau judul lagu",
    example: "{p}dmp3 https://open.spotify.com/track/xxxx",
    notes: [
      "Link YouTube atau YouTube Music diunduh langsung",
      "Link Spotify: judul & artisnya dibaca dulu, lalu dicarikan lagu yang sama di YouTube — Spotify sendiri tidak bisa diunduh langsung (terenkripsi)",
      "Tanpa link, tulis saja judul lagunya seperti {p}play",
      `Maksimal durasi ${CONFIG.MAX_PLAY_MINUTES} menit`,
    ],
    async run(ctx) {
      const raw = ctx.args.join(" ").trim();
      const url = findUrl(raw) || findUrl(quotedText(ctx.msg));

      if (!url && !raw) {
        return ctx.reply(
          `⚠️ Tempel link YouTube/Spotify, atau tulis judul lagunya.\nContoh: \`${ctx.prefix}dmp3 https://open.spotify.com/track/xxxx\``,
        );
      }
      if (!(await guard(ctx))) return;

      if (!url) {
        await ctx.reply(`🔎 *Mencari lagu:* ${raw}\n_Mohon tunggu, sedang diunduh..._`);
        return sendSong(ctx, await searchAndDownloadAudio(raw));
      }

      const platform = detectPlatform(url);

      if (platform === "spotify") {
        await ctx.reply("🔎 *Membaca info lagu dari Spotify...*");
        let query;
        try {
          query = await spotifyTrackQuery(url);
        } catch (err) {
          return ctx.reply(`⚠️ ${err.message}`);
        }
        await ctx.reply(`🔎 *Ketemu, mencari di YouTube:* ${query}\n_Mohon tunggu, sedang diunduh..._`);
        return sendSong(ctx, await searchAndDownloadAudio(query));
      }

      // YouTube/YouTube Music, atau situs lain yang mungkin masih didukung
      // yt-dlp untuk ekstrak audio (Bandcamp, Vimeo, dll) — dicoba langsung.
      await ctx.reply("📥 *Mengunduh audio, tunggu sebentar...*");
      return sendSong(ctx, await downloadAudioWithInfo(url));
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
    notes: [`Mendukung: ${Object.values(PLATFORM_LABEL).filter((l) => l !== "Spotify").join(", ")}`, "Link Spotify pakai {p}dmp3"],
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
      "Khusus video (bukan link SoundCloud/Spotify)",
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
      if (platform === "sc" || platform === "spotify") {
        return ctx.reply(
          `⚠️ \`${ctx.prefix}dlc\` khusus video. Untuk lagu pakai \`${ctx.prefix}dl\` (SoundCloud) atau \`${ctx.prefix}dmp3\` (Spotify/YouTube).`,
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
