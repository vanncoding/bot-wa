import { getJSON, getBuffer } from "../netfetch.js";
import { searchYouTube } from "../downloader.js";
import { toVoiceNote } from "../mediatools.js";
import { quotedText } from "../util.js";

const enc = encodeURIComponent;

const WEATHER = {
  0: "Cerah ☀️", 1: "Cerah berawan 🌤", 2: "Berawan sebagian ⛅", 3: "Mendung ☁️",
  45: "Berkabut 🌫", 48: "Berkabut tebal 🌫", 51: "Gerimis ringan 🌦", 53: "Gerimis 🌦", 55: "Gerimis lebat 🌧",
  56: "Gerimis beku 🌧", 57: "Gerimis beku lebat 🌧", 61: "Hujan ringan 🌦", 63: "Hujan sedang 🌧", 65: "Hujan lebat 🌧",
  66: "Hujan beku 🌧", 67: "Hujan beku lebat 🌧", 71: "Salju ringan 🌨", 73: "Salju 🌨", 75: "Salju lebat ❄️",
  77: "Butiran salju 🌨", 80: "Hujan lokal ringan 🌦", 81: "Hujan lokal 🌧", 82: "Hujan lokal lebat ⛈",
  85: "Salju lokal 🌨", 86: "Salju lokal lebat ❄️", 95: "Badai petir ⛈", 96: "Badai petir dan hujan es ⛈", 99: "Badai petir dan hujan es lebat ⛈",
};

const rateCache = new Map();

async function rates(base) {
  const hit = rateCache.get(base);
  if (hit && Date.now() - hit.at < 3_600_000) return hit.rates;
  const data = await getJSON(`https://open.er-api.com/v6/latest/${base}`);
  if (data.result !== "success" || !data.rates) throw new Error("Kode mata uang tidak dikenal.");
  rateCache.set(base, { rates: data.rates, at: Date.now() });
  return data.rates;
}

const fmtMoney = (n) => new Intl.NumberFormat("id-ID", { maximumFractionDigits: n < 1 ? 6 : 2 }).format(n);

function publicHttpUrl(raw) {
  let text = String(raw || "").trim();
  if (!text) return null;
  if (!/^https?:\/\//i.test(text)) text = `https://${text}`;
  try {
    const url = new URL(text);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host.endsWith(".local") || host === "[::1]" || /^(127|10|0)\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || !host.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export const onlineCommands = [
  {
    name: "cuaca",
    aliases: ["weather"],
    section: "Cari & Info",
    desc: "Cuaca sekarang dan prakiraan 3 hari",
    usage: "{p}cuaca kota",
    example: "{p}cuaca Depok",
    notes: ["Data dari Open-Meteo, butuh internet"],
    async run({ args, reply, prefix }) {
      const q = args.join(" ").trim();
      if (!q) return reply(`⚠️ Tulis nama kotanya.\nContoh: \`${prefix}cuaca Depok\``);
      const geo = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${enc(q)}&count=1&language=id&format=json`);
      const place = geo.results?.[0];
      if (!place) return reply(`⚠️ Kota "${q}" tidak ditemukan.`);
      const w = await getJSON(
        `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
          "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m" +
          "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=3",
      );
      const c = w.current;
      const days = w.daily.time.map((date, i) => {
        const label = new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
        return `• ${label}: ${WEATHER[w.daily.weather_code[i]] || "-"}, ${Math.round(w.daily.temperature_2m_min[i])}° sampai ${Math.round(w.daily.temperature_2m_max[i])}°, peluang hujan ${w.daily.precipitation_probability_max[i] ?? "-"}%`;
      });
      await reply(
        [
          `🌍 *${place.name}${place.admin1 ? `, ${place.admin1}` : ""}, ${place.country || ""}*`,
          `${WEATHER[c.weather_code] || "-"}`,
          `🌡 ${Math.round(c.temperature_2m)}° (terasa ${Math.round(c.apparent_temperature)}°)`,
          `💧 Kelembapan ${c.relative_humidity_2m}%  💨 Angin ${Math.round(c.wind_speed_10m)} km/j`,
          "",
          "*Prakiraan*",
          ...days,
        ].join("\n"),
      );
    },
  },
  {
    name: "sholat",
    aliases: ["jadwalsholat", "salat"],
    section: "Cari & Info",
    desc: "Jadwal sholat hari ini",
    usage: "{p}sholat kota",
    example: "{p}sholat Depok",
    notes: ["Bisa dengan negara: {p}sholat Kuala Lumpur, Malaysia", "Data dari Aladhan, butuh internet"],
    async run({ args, reply, prefix }) {
      const [cityRaw, countryRaw] = args.join(" ").split(",").map((s) => s.trim());
      if (!cityRaw) return reply(`⚠️ Tulis nama kotanya.\nContoh: \`${prefix}sholat Depok\``);
      const base = `https://api.aladhan.com/v1/timingsByCity?city=${enc(cityRaw)}&country=${enc(countryRaw || "Indonesia")}`;
      let data;
      try {
        data = await getJSON(`${base}&method=20`);
      } catch {
        data = await getJSON(base);
      }
      const t = data.data?.timings;
      if (!t) return reply(`⚠️ Jadwal untuk "${cityRaw}" tidak ditemukan.`);
      const clean = (s) => String(s).split(" ")[0];
      await reply(
        [
          `🕌 *Jadwal sholat ${cityRaw}*`,
          `${data.data.date?.readable || ""}`,
          "",
          `• Subuh: ${clean(t.Fajr)}`,
          `• Terbit: ${clean(t.Sunrise)}`,
          `• Dzuhur: ${clean(t.Dhuhr)}`,
          `• Ashar: ${clean(t.Asr)}`,
          `• Maghrib: ${clean(t.Maghrib)}`,
          `• Isya: ${clean(t.Isha)}`,
        ].join("\n"),
      );
    },
  },
  {
    name: "kurs",
    aliases: ["currency"],
    section: "Cari & Info",
    desc: "Kurs mata uang",
    usage: "{p}kurs jumlah dari ke",
    example: "{p}kurs 100 usd idr",
    notes: ["{p}kurs usd → 1 USD ke Rupiah", "Kurs diperbarui sekali sehari, hanya sebagai patokan"],
    async run({ args, reply, prefix }) {
      const tokens = args.filter((t) => !["ke", "to"].includes(t.toLowerCase()));
      let amount = 1;
      if (tokens.length && /^[\d.,]+$/.test(tokens[0])) amount = parseFloat(tokens.shift().replace(",", "."));
      const codes = tokens.map((t) => t.toUpperCase()).filter((t) => /^[A-Z]{3}$/.test(t));
      if (!codes.length || !Number.isFinite(amount)) return reply(`⚠️ Contoh: \`${prefix}kurs 100 usd idr\``);
      const from = codes[0];
      const to = codes[1] || (from === "IDR" ? "USD" : "IDR");
      const table = await rates(from);
      if (!table[to]) return reply(`⚠️ Mata uang ${to} tidak dikenal.`);
      await reply(`💱 ${fmtMoney(amount)} ${from} = *${fmtMoney(amount * table[to])} ${to}*\n_1 ${from} = ${fmtMoney(table[to])} ${to}_`);
    },
  },
  {
    name: "translate",
    aliases: ["tr", "terjemah"],
    section: "Cari & Info",
    desc: "Terjemahkan teks",
    usage: "{p}translate kode-bahasa teks",
    example: "{p}translate en selamat pagi",
    notes: ["Kode bahasa: en, id, ja, ko, ar, zh-CN, dan lain-lain", "Bisa juga reply pesan lalu ketik {p}translate en", "Maksimal 450 karakter"],
    async run({ msg, args, reply, prefix }) {
      const to = (args[0] || "").toLowerCase();
      if (!/^[a-z]{2}(-[a-z]{2})?$/.test(to)) return reply(`⚠️ Contoh: \`${prefix}translate en selamat pagi\``);
      const text = args.slice(1).join(" ").trim() || quotedText(msg);
      if (!text) return reply("⚠️ Tulis teks yang mau diterjemahkan, atau reply pesannya.");
      if (text.length > 450) return reply("⚠️ Teks terlalu panjang (maksimal 450 karakter).");
      const data = await getJSON(`https://api.mymemory.translated.net/get?q=${enc(text)}&langpair=${enc(`autodetect|${to}`)}`);
      const out = data.responseData?.translatedText;
      if (!out || Number(data.responseStatus) !== 200) return reply("⚠️ Terjemahan gagal, coba lagi nanti.");
      await reply(`🌐 *${to}*\n${out}`);
    },
  },
  {
    name: "wiki",
    aliases: ["wikipedia"],
    section: "Cari & Info",
    desc: "Ringkasan dari Wikipedia bahasa Indonesia",
    usage: "{p}wiki topik",
    example: "{p}wiki Candi Borobudur",
    async run({ args, reply, prefix }) {
      const q = args.join(" ").trim();
      if (!q) return reply(`⚠️ Tulis topiknya.\nContoh: \`${prefix}wiki Candi Borobudur\``);
      const found = await getJSON(`https://id.wikipedia.org/w/rest.php/v1/search/title?q=${enc(q)}&limit=1`);
      const page = found.pages?.[0];
      if (!page) return reply(`⚠️ Tidak ada artikel untuk "${q}".`);
      const s = await getJSON(`https://id.wikipedia.org/api/rest_v1/page/summary/${enc(page.key)}`);
      const extract = String(s.extract || "").slice(0, 900);
      if (!extract) return reply(`⚠️ Ringkasan untuk "${page.title}" tidak tersedia.`);
      await reply(`📚 *${s.title}*\n\n${extract}${s.extract.length > 900 ? "..." : ""}\n\n🔗 ${s.content_urls?.desktop?.page || `https://id.wikipedia.org/wiki/${enc(page.key)}`}\n_Sumber: Wikipedia (CC BY-SA)_`);
    },
  },
  {
    name: "yts",
    aliases: ["ytsearch"],
    section: "Cari & Info",
    heavy: true,
    desc: "Cari video YouTube",
    usage: "{p}yts kata kunci",
    example: "{p}yts tutorial excel dasar",
    notes: ["Hasilnya bisa diunduh dengan {p}yt link atau {p}ytmp3 link"],
    async run({ args, reply, prefix }) {
      const q = args.join(" ").trim();
      if (!q) return reply(`⚠️ Tulis kata kuncinya.\nContoh: \`${prefix}yts tutorial excel dasar\``);
      const results = await searchYouTube(q, 5);
      if (!results.length) return reply("⚠️ Tidak ada hasil.");
      await reply(
        [`🔎 *${q}*`, ...results.map((r, i) => `\n${i + 1}. *${r.title}*\n👤 ${r.uploader} • ⏱ ${r.duration}\nhttps://youtu.be/${r.id}`), `\nUnduh: \`${prefix}yt link\` atau \`${prefix}ytmp3 link\``].join("\n"),
      );
    },
  },
  {
    name: "shortlink",
    aliases: ["short", "pendekin"],
    section: "Alat",
    desc: "Pendekkan link",
    usage: "{p}shortlink link",
    example: "{p}shortlink https://contoh.com/halaman-yang-panjang",
    async run({ args, reply, prefix }) {
      const url = publicHttpUrl(args[0]);
      if (!url) return reply(`⚠️ Link tidak valid.\nContoh: \`${prefix}shortlink https://contoh.com/halaman-panjang\``);
      const data = await getJSON(`https://is.gd/create.php?format=json&url=${enc(url)}`);
      if (!data.shorturl) return reply(`⚠️ ${data.errormessage || "Gagal mempendek link."}`);
      await reply(`🔗 ${data.shorturl}`);
    },
  },
  {
    name: "ssweb",
    aliases: ["screenshot"],
    section: "Alat",
    desc: "Screenshot tampilan sebuah website",
    usage: "{p}ssweb link",
    example: "{p}ssweb https://wikipedia.org",
    notes: ["Memakai layanan screenshot pihak ketiga (thum.io)"],
    async run({ sock, msg, jid, args, reply, prefix }) {
      const url = publicHttpUrl(args[0]);
      if (!url) return reply(`⚠️ Link tidak valid.\nContoh: \`${prefix}ssweb https://wikipedia.org\``);
      await reply("📸 *Mengambil screenshot...*");
      const { buffer, type } = await getBuffer(`https://image.thum.io/get/width/1280/crop/900/noanimate/${url}`);
      if (!type.startsWith("image/") || buffer.length < 1000) return reply("⚠️ Screenshot gagal diambil.");
      await sock.sendMessage(jid, { image: buffer, caption: url }, { quoted: msg });
    },
  },
  {
    name: "tts",
    aliases: ["suara"],
    section: "Media",
    desc: "Ubah teks jadi suara (voice note)",
    usage: "{p}tts kode-bahasa teks",
    example: "{p}tts id selamat pagi semuanya",
    notes: ["Bahasa bawaan: id. Contoh lain: en, ja, ar", "Maksimal 200 karakter, memakai layanan suara Google"],
    async run({ sock, msg, jid, args, reply, prefix }) {
      let lang = "id";
      let words = args;
      if (/^[a-z]{2}(-[a-z]{2})?$/i.test(args[0] || "") && args.length > 1) {
        lang = args[0].toLowerCase();
        words = args.slice(1);
      }
      const text = words.join(" ").trim() || quotedText(msg);
      if (!text) return reply(`⚠️ Tulis teksnya.\nContoh: \`${prefix}tts id selamat pagi\``);
      if (text.length > 200) return reply("⚠️ Teks terlalu panjang (maksimal 200 karakter).");
      const { buffer, type } = await getBuffer(`https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${enc(lang)}&q=${enc(text)}`);
      if (!type.includes("audio") || buffer.length < 500) return reply("⚠️ Layanan suara tidak merespons, coba lagi nanti.");
      const voice = await toVoiceNote(buffer);
      await sock.sendMessage(jid, { audio: voice, mimetype: "audio/ogg; codecs=opus", ptt: true }, { quoted: msg });
    },
  },
];
