# VANN BOT WA

Bot WhatsApp berbasis Baileys yang jalan di Termux. Sekarang berisi 107 perintah: stiker (termasuk stiker bersuara), edit media, download, pencarian info, catatan dan pengingat, alat harian, pengelolaan grup, dan pengaturan akses.

Ketik `.menu` di chat untuk melihat semua perintah beserta penjelasannya, `.menu media` untuk isi satu kategori saja, `.menu play` untuk cara pakai satu perintah, dan `.panduan` untuk panduan singkat. Awalan `!` juga bisa dipakai (misalnya `!d pamit tulus`).

## Perintah untuk pengguna

| Kategori | Perintah |
| --- | --- |
| Stiker | `.s` `.sa` (bersuara) `.smeme` `.brat` `.take` `.toimg` `.tomp3` |
| Media | `.vn` (jadi voice note) `.efek` `.gif` `.compress` `.potong` `.rotate` `.filter` `.topdf` `.tts` |
| Download | `.play` (alias `.d`) `.dl` `.dmp3` (lagu dari YouTube/Spotify) |
| Cari & Info | `.cuaca` `.sholat` `.kurs` `.translate` `.wiki` `.yts` `.waktu` `.tanggal` |
| Alat | `.shortlink` `.ssweb` `.ocr` `.qr` `.kalkulator` `.password` `.base64` `.hash` `.konversi` `.umur` `.bmi` |
| Catatan | `.ingatkan` `.listingat` `.hapusingat` `.catat` `.catatan` `.hapuscatatan` |
| Hiburan | `.dadu` `.koin` `.pilih` `.acak` |
| Grup | `.infogrup` `.adminlist` `.aturan` `.polling` |
| Info | `.menu` `.menugrup` `.panduan` `.limit` `.ping` `.id` `.profil` `.owner` `.lapor` |

Contoh cepat:

- `.s` pada foto/video, `.sa` pada video bersuara, `.brat halo semua`, `.smeme atas|bawah` pada foto
- `.play pamit tulus`, `.dl https://vt.tiktok.com/xxxx`
- Reply audio lalu `.efek bass`, reply video lalu `.potong 0:10 0:30`, reply foto lalu `.filter sepia` atau `.topdf`
- `.cuaca depok`, `.sholat depok`, `.kurs 100 usd idr`, `.translate en selamat pagi`, `.wiki candi borobudur`
- `.ingatkan 30m minum obat`, `.catat beli galon`
- `.kalkulator 12*(3+4)`, `.konversi 10 km mi`, `.umur 17-05-2001`

Opsi stiker: `.s 5` (5 detik pertama), `.s contain` (tanpa crop), `.brat putih teks` (latar putih).

Satu link untuk semua: `.dl link` otomatis mendeteksi TikTok, Instagram (termasuk Threads), YouTube, Facebook, X, Pinterest, dan SoundCloud — tidak perlu perintah khusus per platform lagi.

Khusus lagu: `.dmp3 link` menerima link YouTube, YouTube Music, atau Spotify. Link YouTube/YouTube Music diunduh langsung; link Spotify dibaca judul dan artisnya lalu dicarikan lagu yang sama di YouTube (lihat bagian "Soal .dmp3 dan Spotify" di bawah). Tanpa link, `.dmp3 judul lagu` kerjanya sama seperti `.play`.

## Perintah admin grup

Dipakai oleh admin grup di dalam grup (owner dan admin bot juga bisa). Ketik `.menugrup` untuk daftar lengkap dengan contoh.

`.tagall` `.hidetag` `.kick` `.promote` `.demote` `.grup buka/tutup` `.linkgrup` `.setaturan` `.antilink` `.welcome` `.setwelcome` `.warn` `.unwarn` `.cekwarn` `.undian`

Bot harus dijadikan admin grup supaya `.kick`, `.promote`, `.demote`, `.grup`, `.linkgrup`, dan `.antilink` bisa jalan. Cara menentukan orang: tag, reply pesannya, atau ketik nomornya.

- `.antilink on` menghapus link grup WhatsApp, `.antilink semua` menghapus semua link. Pelanggar diberi peringatan dan dikeluarkan di peringatan ke-3. Admin grup tidak kena.
- `.warn` memberi peringatan manual. Peringatan ke-3 otomatis mengeluarkan anggota.
- `.welcome on` menyambut anggota baru dan memberi tahu anggota yang keluar. Isinya bisa diubah dengan `.setwelcome Halo {user}, selamat datang di {grup}!`.

## Perintah admin bot dan owner

Hanya owner dan orang yang diberi akses admin. Ketik `.menuadmin` untuk daftar lengkap dengan contoh.

| Perintah | Fungsi |
| --- | --- |
| `.addakses` `.delakses` `.listakses` | Kelola akses per orang |
| `.addgrup` `.delgrup` | Kelola akses per grup (jalankan di dalam grup) |
| `.ban` `.unban` `.banlist` | Blokir orang dari bot |
| `.antidelete on/off` | Tampilkan ulang pesan yang dihapus di chat ini |
| `.antiviewonce on/off` | Tampilkan otomatis foto/video sekali-lihat di chat ini |
| `.vv` | Buka satu foto/video sekali-lihat secara manual |
| `.editlog` | Lihat riwayat sebuah pesan yang sudah diedit (reply pesannya) |
| `.maintenance on/off` | Mode perbaikan |
| `.status` `.statistik` `.device` `.clean` `.leave` | Info dan pemeliharaan |

Khusus owner: `.addadmin` `.deladmin` `.listadmin` `.mode public/private` `.broadcast` `.setlimit` `.resetlimit` `.backup` `.restart` `.join`.

Cara menentukan orang: ketik nomornya (`08123456789`), reply pesannya, tag orangnya, atau kirim kontaknya dengan caption perintah.

## Instalasi di Termux

Pakai Termux dari F-Droid.

```
pkg update && pkg upgrade -y
pkg install nodejs-lts ffmpeg git python tesseract -y
pip install -U yt-dlp
```

Clone dan install:

```
git clone https://github.com/vanncoding/bot-wa.git
cd bot-wa
npm install
```

Isi nomor owner di `config.js` (`OWNER`), lalu jalankan:

```
chmod +x start.sh
./start.sh
```

`start.sh` menjalankan bot dan menyalakannya lagi otomatis kalau berhenti, jadi `.restart` bisa dipakai. Hentikan dengan Ctrl+C (bukan Ctrl+Z). Kalau mau tanpa `start.sh`, pakai `node index.js`.

Saat pertama jalan, bot minta nomor WhatsApp (format `628xxx`) lalu menampilkan kode pairing. Masukkan di WhatsApp: Perangkat tertaut, Tautkan dengan nomor telepon. Sesi tersimpan di folder `auth`.

Supaya bot tidak mati saat layar HP terkunci, `start.sh` menjalankan `termux-wake-lock`. Matikan juga penghematan baterai untuk Termux di pengaturan Android.

## Konfigurasi

Semua ada di `config.js`.

| Nama | Isi |
| --- | --- |
| `BOT_NAME` | Nama bot di menu |
| `OWNER`, `OWNER_NAME` | Nomor owner (format `628xxx`, boleh lebih dari satu) dan nama untuk `.owner` |
| `PREFIX`, `PREFIXES` | Awalan untuk tampilan menu, dan daftar awalan yang dikenali |
| `DEFAULT_MODE` | `private` atau `public` (dipakai sebelum pernah diatur lewat `.mode`) |
| `NOTIF_NO_ACCESS` | Kirim pemberitahuan "belum punya akses" di chat pribadi |
| `PACKNAME`, `AUTHOR` | Nama pack dan author stiker |
| `MAX_VIDEO_SECONDS`, `MAX_AUDIO_SECONDS`, `MAX_WEBP_BYTES` | Batas stiker |
| `SOUND_WRAP`, `SOUND_SIDECAR` | Pengaturan stiker bersuara |
| `MAX_DOWNLOAD_MB`, `MAX_PLAY_MINUTES` | Batas ukuran download dan durasi lagu `.play` |
| `DAILY_LIMIT` | Kuota download per orang per hari (`0` = tanpa batas). Owner dan admin tidak dibatasi. Bisa diubah lewat `.setlimit` |
| `QUEUE_MAX`, `USER_QUEUE_MAX`, `JOB_TIMEOUT_SEC` | Panjang antrean, jatah antrean per orang, batas waktu satu proses |
| `AUTO_TYPING` | Tampilkan status "sedang mengetik" saat bot memproses perintah |
| `FLOOD_MAX`, `FLOOD_WINDOW_SEC`, `FLOOD_MUTE_SEC` | Pembatas spam: lebih dari `FLOOD_MAX` perintah dalam `FLOOD_WINDOW_SEC` detik membuat orang itu didiamkan selama `FLOOD_MUTE_SEC` detik. Admin tidak kena |
| `TEMP_MAX_AGE_MIN`, `CLEAN_INTERVAL_MIN` | Pembersihan folder temp otomatis |
| `TIMEZONE` | Zona waktu untuk reset kuota, `.tanggal`, dan `.ingatkan` |
| `NOTIFY_OWNER` | Kirim notifikasi status bot ke nomor owner |
| `WARN_RAM_FREE_PERCENT`, `WARN_RSS_MB`, `WARN_TEMP_MB` | Batas peringatan RAM HP, RAM bot, dan folder temp |
| `HEARTBEAT_URL`, `HEARTBEAT_MIN` | Ping berkala ke layanan pemantau (kosongkan kalau tidak dipakai) |
| `PROFILE_STATUS` | Ubah info (About) akun bot jadi aktif/offline otomatis |
| `DEVICE_PROFILE` | `ubuntu` (bawaan) atau `android` (lihat bagian foto sekali-lihat) |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Buat AI auto-reply (`.aion`, lihat bagian "AI auto-reply" di bawah) |
| `COOKIES_FILE`, `FONT_FILE` | File cookies untuk konten yang butuh login, dan font untuk `.brat` dan `.smeme` (opsional) |
| `USE_PAIRING_CODE` | `true` pakai kode pairing, `false` pakai QR |

## Akses bot

Bot berjalan di mode `private`: yang boleh memakai hanya owner, admin, orang yang diberi akses, dan anggota grup yang diberi akses. Selain itu bot diam saja (di chat pribadi bot membalas pemberitahuan sekali per 10 menit). Orang yang diblokir dengan `.ban` tidak pernah dibalas, walau mode `public`.

Orang yang diberi akses bisa memakai bot di chat pribadi maupun grup mana pun. Anggota grup yang diberi akses bisa memakai bot hanya di grup itu. Daftar tersimpan di `data/access.json`.

Kalau perintah owner ditolak padahal nomormu sudah di `OWNER`, ketik `.id`. WhatsApp kadang memakai ID khusus (`@lid`) selain nomor telepon, jadi tambahkan angka yang muncul di `.id` ke daftar `OWNER`.

## Antrean, kuota, dan pembatas spam

Perintah yang berat (stiker, edit media, download, OCR) dikerjakan satu per satu. Kalau bot sedang sibuk, permintaan masuk antrean dan pengguna diberi tahu posisinya. Satu orang maksimal punya `USER_QUEUE_MAX` permintaan di antrean.

Perintah download memakai kuota harian, dihitung hanya kalau download berhasil. Pembatas spam mendiamkan sementara orang yang mengirim terlalu banyak perintah dalam waktu singkat.

## Layanan pihak ketiga

Beberapa perintah mengirim teks atau link yang kamu ketik ke layanan di internet, jadi jangan dipakai untuk data yang sensitif.

| Perintah | Layanan |
| --- | --- |
| `.cuaca` | Open-Meteo |
| `.sholat` | Aladhan |
| `.kurs` | open.er-api.com |
| `.translate` | MyMemory |
| `.wiki` | Wikipedia |
| `.shortlink` | is.gd |
| `.ssweb` | thum.io |
| `.tts` | layanan suara Google (tidak resmi) |
| `.aion`/AI auto-reply | Gemini API (Google) — isi pesan orang lain dikirim untuk diproses |
| `.play`, `.dl`, `.yts`, `.dmp3` | YouTube dan situs lain lewat yt-dlp |
| `.dmp3` (khusus link Spotify) | open.spotify.com (oEmbed resmi, metadata publik saja) |

Layanan gratis seperti ini bisa berubah, dibatasi, atau mati sewaktu-waktu. Kalau satu perintah gagal terus, kemungkinan layanannya yang bermasalah.

## Soal .dmp3 dan Spotify

Penting untuk dipahami: **lagu di Spotify tidak bisa diunduh langsung**, dengan cara apa pun — filenya terenkripsi khusus untuk aplikasi Spotify, dan `yt-dlp` (atau alat sejenis manapun) memang sengaja tidak mendukung ini. Jadi `.dmp3` **tidak mengambil file asli dari Spotify**.

Yang sebenarnya terjadi kalau kirim link Spotify ke `.dmp3`:
1. Bot baca judul lagu + nama artis dari link itu (lewat oEmbed resmi Spotify, data publik yang memang disediakan untuk ditampilkan di luar Spotify — bukan membobol apa pun)
2. Judul + artis itu dicari di YouTube
3. Hasil pencarian pertama yang diunduh audionya

Jadi hasilnya **versi yang paling cocok yang ditemukan di YouTube**, bukan file asli Spotify. Biasanya sama persis (rekaman studio resmi juga ada di YouTube), tapi sesekali bisa ketemu versi live/cover/remix kalau YouTube-nya kebetulan tidak punya upload resmi dengan judul yang pas. Link YouTube dan YouTube Music beda cerita — itu diunduh langsung dari sumbernya, bukan lewat pencarian.

## Stiker bersuara

Stiker bersuara di WhatsApp terdiri dari dua file yang diunggah terpisah (WebP animasi dan audio Ogg Opus), lalu disatukan dalam satu pesan. Baileys belum punya field audio untuk stiker, jadi bot menambahkannya sendiri saat pesan di-encode (lihat `lib/soundSticker.js`). Suara baru terdengar kalau WhatsApp penerima sudah mendapat fitur ini.

Kalau stiker terkirim tapi tidak ada ikon speaker atau suaranya tidak bunyi, coba `.sa plain`, `.sa nosc`, `.sa next`, atau `.sa plain nosc`. Opsi yang berhasil bisa dijadikan default lewat `SOUND_WRAP` dan `SOUND_SIDECAR`. `.sa separate` memaksa mode lama (stiker lalu VN terpisah).

## Font untuk .brat dan .smeme

Bot mencari font otomatis (di Android biasanya ada di `/system/fonts`). Kalau muncul pesan font tidak ditemukan, taruh satu file font `.ttf` di `assets/font.ttf`. Pakai nama file tanpa spasi.

## Pesan dihapus, diedit, dan foto/video sekali-lihat

Dua fitur ini hanya bisa diatur admin dan mati secara bawaan.

- `.antidelete on` menampilkan ulang pesan yang dihapus di chat itu. Hanya pesan yang masuk saat bot sedang aktif yang bisa ditampilkan.
- `.antiviewonce on` menampilkan otomatis foto/video sekali-lihat yang dikirim di chat itu. Untuk satu pesan saja, reply pesannya dengan `.vv`.
- Owner bisa menyalakannya untuk semua chat sekaligus: `.antidelete semua on`, `.antiviewonce semua on`.
- `.editlog` beda dari dua di atas: ini bukan on/off, tapi langsung aktif terus (seperti `.vv`). Reply pesan apa pun yang pernah diedit, lalu ketik `.editlog`, nanti muncul semua versinya lengkap dengan jam edit — mirip log percakapan. Kalau pesannya belum pernah diedit, bot bilang begitu. Riwayatnya tersimpan di memori (bukan file), jadi hilang kalau bot di-restart, dan hanya pesan yang masuk sejak bot aktif yang bisa dilacak.
- Status kedua fitur selalu terlihat oleh semua orang di bagian "Status di chat ini" pada `.menu`. Beri tahu anggota grup kalau fitur ini dinyalakan, karena menyangkut privasi mereka.

### Foto sekali-lihat tidak muncul

Kalau `.antiviewonce` atau `.vv` hanya menjawab bahwa pesannya kosong, artinya WhatsApp tidak mengirim isi media sekali-lihat ke bot. Itu terjadi kalau bot tertaut sebagai perangkat desktop atau browser (profil `ubuntu`, bawaan), sama seperti WhatsApp Web yang tidak bisa membuka foto sekali-lihat.

Dari laporan di repo Baileys, yang menentukan adalah identitas perangkat yang dikirim bot saat menautkan. Pada pengujian di laporan itu, identitas desktop menghasilkan amplop kosong dan identitas Android menghasilkan media utuh. Ini bukan dokumentasi resmi WhatsApp dan hasilnya bisa berbeda per akun.

Cara mencoba (di cabang terpisah supaya bot yang sudah jalan tetap aman):

1. `git checkout -b perangkat-android`
2. `npm install @whiskeysockets/baileys@7.0.0-rc14` (versi 6.7 selalu mengirim identitas web)
3. Ubah `DEVICE_PROFILE` di `config.js` menjadi `"android"`.
4. Di WhatsApp, keluarkan perangkat bot yang lama dari Perangkat tertaut.
5. Di Termux: `pkill -9 -f node`, `rm -rf auth`, jalankan bot, lalu tautkan ulang dengan kode pairing.
6. Cek dengan `.device`, lalu minta orang lain mengirim foto sekali-lihat ke grup yang `.antiviewonce`-nya sudah menyala.

Kalau pairing gagal, kembalikan `DEVICE_PROFILE` ke `"ubuntu"` dan ke Baileys 6.7 (`git checkout main && npm install`), lalu tautkan ulang.

## Notifikasi dan status bot

Nomor di `OWNER` otomatis mendapat pesan dari bot untuk:

- bot menyala, dan bot tersambung kembali setelah putus lebih dari satu menit
- bot dimatikan dengan Ctrl+C atau `kill` (bot yang di-kill paksa atau mati karena HP mati tidak bisa memberi kabar)
- error yang tidak tertangani (maksimal sekali per jam untuk error yang sama)
- peringatan RAM HP menipis, RAM bot terlalu besar, atau folder temp membengkak (maksimal sekali per jam)
- laporan dari pengguna lewat `.lapor`

Untuk pengguna, `.maintenance on Update dulu, balik jam 8` membuat bot menjawab pesan itu ke siapa pun yang mencoba memakai bot (maksimal sekali per 5 menit per chat). Owner dan admin tetap bisa memakai bot.

Kalau bot mati total (HP mati, Termux tertutup, internet putus), bot tidak bisa mengabari sendiri. Isi `HEARTBEAT_URL` dengan alamat ping dari layanan pemantau (misalnya healthchecks.io atau Uptime Kuma), dan layanan itulah yang memberi peringatan ke email atau Telegram kalau ping berhenti.

`PROFILE_STATUS: true` mengubah info (About) akun bot menjadi "aktif" saat menyala dan "offline" saat dimatikan normal. Jangan dinyalakan kalau bot berjalan di nomor pribadimu.

## Masalah umum

**`Menunggu pesan ini...` di WhatsApp**
Sesi enkripsi tidak sinkron. Keluarkan perangkat bot di WhatsApp (Perangkat tertaut), lalu `pkill -9 -f node`, `rm -rf auth`, jalankan bot lagi, dan tautkan ulang. Hindari menguji bot di chat ke diri sendiri kalau akun yang sama tertaut di beberapa perangkat.

**Download gagal**
Update yt-dlp: `pip install -U yt-dlp`. Konten private atau yang butuh login tidak bisa diunduh kecuali `cookies.txt` disediakan.

**"Gagal mengambil medianya (mungkin sudah kedaluwarsa...)"**
Bot mengambil bytes foto/video **sebelum** masuk antrean, bukan saat gilirannya tiba, supaya media yang menunggu lama di antrean tidak gagal gara-gara linknya sudah kedaluwarsa di server WhatsApp. Kalau pesan ini tetap muncul, berarti pengambilannya gagal sejak awal (jaringan terputus sesaat, atau media memang sudah lama/terhapus) — kirim ulang medianya.

**`ffmpeg` atau `tesseract` tidak ditemukan**
`pkg install ffmpeg tesseract`. Untuk bahasa Indonesia di OCR, pasang data bahasa `ind` untuk tesseract. Tanpa itu, OCR memakai bahasa Inggris.

**`.brat` atau `.smeme` error soal drawtext**
Build ffmpeg tanpa dukungan font. Coba `pkg reinstall ffmpeg`.

**`.kick`, `.promote`, atau `.antilink` tidak jalan**
Bot belum jadi admin grup.

## Struktur

```
index.js              koneksi dan router perintah
config.js             pengaturan
start.sh              menjalankan bot dan menyalakannya lagi otomatis
lib/cmd/              daftar perintah (stiker, media, download, info online, alat, utilitas, grup, admin, owner, menu)
lib/access.js         data dan pengecekan akses
lib/groups.js         data grup, admin grup, peringatan
lib/queue.js          antrean proses
lib/limit.js          kuota harian
lib/db.js             penyimpanan data JSON
lib/system.js         status dan pembersih temp
lib/media.js          konversi stiker, audio, gambar (ffmpeg)
lib/mediatools.js     efek audio, compress, potong, rotate, filter (ffmpeg)
lib/textSticker.js    stiker brat dan meme
lib/soundSticker.js   pengiriman stiker bersuara
lib/downloader.js     download lewat yt-dlp
lib/antidelete.js     tampilkan pesan dihapus dan media sekali-lihat
lib/editHistory.js    catat riwayat pesan yang diedit (buat .editlog)
lib/ai.js             klien Gemini API
lib/aiState.js         status on/off, status sibuk, riwayat obrolan AI
lib/aiReply.js         logika balas otomatis AI (dipanggil dari index.js)
lib/cmd/ai.js          perintah tersembunyi .aion/.aioff/.aistatus/.aireset
lib/antilink.js       hapus link di grup
lib/welcome.js        sambutan anggota baru
lib/notify.js         notifikasi status ke owner dan pemantauan sumber daya
```

## AI auto-reply (pengganti owner di chat pribadi)

Fitur ini **sengaja tidak muncul di `.menu`, `.menuadmin`, atau `.menugrup`** — bahkan `.menu <nama-perintah>` langsung untuk perintah ini pun dibilang "tidak ditemukan". Cuma owner yang tahu dan yang atur sendiri.

Cara pakai:

| Perintah | Fungsi |
| --- | --- |
| `.aion teks status (opsional)` | Nyalakan AI untuk SEMUA chat pribadi, sekalian atur status kalau diisi |
| `.aioff` | Matikan |
| `.aistatus teks` | Ganti status tanpa nyala/matiin. Tanpa teks = lihat status & on/off sekarang |
| `.aireset nomor` | Hapus riwayat obrolan AI dengan satu kontak (reply/tag/nomor) |

Contoh: `.aion lagi di kampus sampai jam 3 sore`.

**Cara kerjanya:** kalau dinyalakan, setiap chat pribadi dari orang lain (bukan grup, bukan dari kamu sendiri) yang bukan perintah bot akan otomatis dijawab AI, seolah kamu yang jawab — ngobrol natural, inget histori chat per kontak (sampai 14 giliran terakhir). Begitu AI pertama kali membalas satu kontak (atau setelah 6 jam tanpa interaksi), bot mengirim satu baris pemberitahuan dulu ("(Vann lagi ..., dibales asisten otomatis dulu ya 🤖)") sebelum balasan AI-nya — supaya orangnya tahu ini asisten, bukan kamu langsung, tapi tidak diulang-ulang tiap pesan biar tetap kerasa ngobrol biasa. AI juga diinstruksikan untuk jujur kalau ditanya langsung "ini AI ya?" dan tidak akan mengambil keputusan atau janji apa pun atas namamu.

**Mesin AI-nya:** Gemini API dari Google (gratis, lihat `GEMINI_API_KEY` di bawah). Kalau API key belum diisi atau sedang error, bot tetap membalas dengan pesan jujur ("lagi ada gangguan, nanti dibales manual ya") daripada diam saja atau error aneh.

Batasan yang perlu diketahui:
- Cuma berlaku di chat pribadi. Pesan di grup tidak pernah dijawab AI, walau nyala.
- Riwayat obrolan tiap kontak tersimpan di `data/ai.json` (bukan cuma memori), jadi tidak hilang kalau bot di-restart — beda dari `.editlog` yang memang sengaja cuma di memori.
- Tingkat gratis Gemini API ada batas jumlah pemakaian per hari/menit. Kalau pesan masuk sangat banyak, bisa kena limit dan balasannya jadi pesan "ada gangguan" tadi.
- Data percakapan dikirim ke server Google untuk diproses — jangan nyalain AI ini untuk kontak yang suka membahas hal sangat pribadi/sensitif kalau tidak nyaman datanya diproses pihak ketiga.

### Setup Gemini API (gratis)

1. Buka [aistudio.google.com](https://aistudio.google.com), login pakai akun Google.
2. Klik "Get API key" → buat key baru. Jangan dihubungkan ke billing supaya tetap di tingkat gratis.
3. Taruh key itu di `config.js`:
   ```js
   GEMINI_API_KEY: "AIzaSy...",
   ```
4. Ketik `.aion` di bot.

`GEMINI_MODEL` di `config.js` (bawaan `gemini-3.5-flash-lite`) bisa diganti kalau Google sewaktu-waktu mengubah nama model tingkat gratisnya — Google cukup sering memensiunkan nama model lama (API key yang baru dibuat biasanya tidak kebagian model-model lama itu lagi, walau masih kelihatan di daftar).

Kalau `.aion` gagal terus dengan error **404** dari Gemini, cek dulu daftar model yang masih bisa dipakai API key-mu. Jalankan ini di Termux (ganti `ISI_API_KEY` dengan key aslimu):
```
curl "https://generativelanguage.googleapis.com/v1beta/models?key=ISI_API_KEY"
```
Cari nama model yang di bagian `"supportedGenerationMethods"`-nya ada `"generateContent"`, lalu tempel nama itu ke `GEMINI_MODEL` di `config.js`.

Kalau errornya malah **"Gemini API terlalu lama merespons"**: bot sudah otomatis mencoba 2 kali sebelum menyerah (berguna buat koneksi yang kadang lambat/putus, misal lewat VPN atau data seluler yang tidak stabil). Kalau tetap gagal terus, itu tandanya memang jaringan ke server Google sedang bermasalah dari lokasimu, bukan salah konfigurasi.

## Catatan

Baileys adalah library tidak resmi dan WhatsApp bisa memblokir nomor yang dipakai untuk bot. Sebaiknya pakai nomor cadangan. Perintah yang mengirim banyak pesan sekaligus (`.broadcast`, `.tagall` di grup besar) menambah risiko itu. Jangan commit folder `auth` karena berisi sesi login, dan tambahkan `data/`, `temp/`, serta `cookies.txt` ke `.gitignore`.
