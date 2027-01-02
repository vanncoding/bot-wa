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
  MAX_VIDEO_SECONDS: 10,
  MAX_AUDIO_SECONDS: 9.9,
  MAX_WEBP_BYTES: 1_000_000,
  // Cetak log lengkap ke Termux tiap kali ada protocolMessage (notifikasi
  // sistem seperti edit/hapus pesan) atau event messages.update masuk.
  // Nyalakan ini kalau .editlog masih tidak nangkep edit, lalu kirim log
  // Termux-nya. Matikan lagi (false) kalau sudah beres, biar log tidak
  // terlalu ramai.
  DEBUG_EDIT_LOG: true,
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
  DEVICE_PROFILE: "ubuntu",
  // AI auto-reply (.aion/.aioff/.aistatus/.aireset -- sengaja tidak ada
  // di .menu). Isi GEMINI_API_KEY dulu sebelum nyalain .aion, ambil
  // gratis di aistudio.google.com (login Google -> "Get API key",
  // jangan dihubungkan ke billing supaya tetap gratis).
  GEMINI_API_KEY: "",
  // gemini-1.5-flash dan gemini-2.5-flash sudah dipensiunkan Google untuk
  // API key BARU (per kebijakan Google, cuma pengguna lama model itu yang
  // masih boleh pakai). Ini nama model terbaru yang direkomendasikan
  // Google sendiri untuk proyek baru per awal 2027. Kalau suatu saat
  // error 404 lagi (tandanya Google ganti nama model lagi), jalankan
  // perintah curl di README bagian "AI auto-reply" buat lihat daftar
  // model yang masih bisa dipakai key-mu, lalu ganti baris ini.
  GEMINI_MODEL: "gemini-3.5-flash-lite",
  USE_PAIRING_CODE: true,
  TEMP_DIR: "./temp",
};
