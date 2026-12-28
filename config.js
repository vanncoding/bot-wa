export const CONFIG = {
  BOT_NAME: "VANN BOT WA🤖💻",
  OWNER: ["628xxxxxxxxxx"],
  OWNER_NAME: "Vann",
  PREFIX: ".",
  PREFIXES: [".", "!"],
  DEFAULT_MODE: "private",
  NOTIF_NO_ACCESS: true,
  PACKNAME: "VANN BOT WA🤖💻",
  AUTHOR: "Vann",
  // 15 detik ini sudah dites nyata pakai video uji yang sengaja dibuat berat
  // (banyak detail+gerak terus-menerus), hasilnya tetap di bawah 1MB karena
  // mediaToSticker otomatis menurunkan fps untuk durasi yang lebih panjang.
  // Video yang isinya lebih "tenang" malah jauh lebih kecil dari batas ini.
  // Mau dicoba lebih panjang (misal 20)? Boleh, tapi makin besar peluang
  // ffmpeg perlu mengambil jalan fallback (fps sangat rendah) untuk video
  // yang ramai geraknya. 15 adalah titik aman berdasarkan pengujian.
  MAX_VIDEO_SECONDS: 15,
  MAX_AUDIO_SECONDS: 15,
  // WhatsApp resminya membatasi stiker animasi 500KB, tapi di lapangan
  // banyak yang berhasil kirim sampai ~1MB. Ini batas kerja bot, bukan
  // jaminan dari WhatsApp — kalau ketemu kasus gagal terkirim karena
  // kebesaran, turunkan angka ini.
  MAX_WEBP_BYTES: 1_000_000,
  SOUND_WRAP: "wrapped",
  SOUND_SIDECAR: "prev",
  MAX_DOWNLOAD_MB: 50,
  MAX_PLAY_MINUTES: 10,
  DAILY_LIMIT: 20,
  QUEUE_MAX: 15,
  USER_QUEUE_MAX: 3,
  JOB_TIMEOUT_SEC: 240,
  AUTO_TYPING: true,
  FLOOD_MAX: 6,
  FLOOD_WINDOW_SEC: 10,
  FLOOD_MUTE_SEC: 60,
  TEMP_MAX_AGE_MIN: 15,
  CLEAN_INTERVAL_MIN: 30,
  TIMEZONE: "Asia/Jakarta",
  COOKIES_FILE: "./cookies.txt",
  FONT_FILE: "./assets/font.ttf",
  NOTIFY_OWNER: true,
  WARN_RAM_FREE_PERCENT: 5,
  WARN_TEMP_MB: 200,
  WARN_RSS_MB: 500,
  HEARTBEAT_URL: "",
  HEARTBEAT_MIN: 5,
  PROFILE_STATUS: false,
  PROFILE_STATUS_ON: "🟢 Bot aktif • ketik .menu",
  PROFILE_STATUS_OFF: "🔴 Bot sedang offline",
  DEVICE_PROFILE: "android",
  USE_PAIRING_CODE: true,
  TEMP_DIR: "./temp",
};
