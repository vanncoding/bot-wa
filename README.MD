# VANN BOT WA

Bot WhatsApp berbasis Baileys yang jalan di Termux. Bisa bikin stiker (termasuk stiker bersuara), download lagu dan video dari berbagai sosmed, plus beberapa alat bantu. Akses bot bisa dibatasi per orang atau per grup.

## Perintah untuk pengguna

Ketik `.menu` di chat untuk melihat daftar lengkap, `.menu play` untuk cara pakai satu perintah, dan `.panduan` untuk panduan singkat. Awalan `!` juga bisa dipakai (misalnya `!d pamit tulus`).

| Perintah                   | Fungsi                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------- |
| `.s`                       | Foto atau video jadi stiker                                                           |
| `.sa`                      | Video jadi stiker bersuara                                                            |
| `.smeme atas\|bawah`       | Stiker dengan teks meme (foto atau video)                                             |
| `.brat teks`               | Teks jadi stiker gaya brat                                                            |
| `.take pack\|author`       | Ganti nama pack stiker (reply stiker)                                                 |
| `.toimg`                   | Stiker jadi gambar PNG                                                                |
| `.tomp3`                   | Video jadi audio MP3                                                                  |
| `.play judul artis`        | Cari lagu dan kirim sebagai MP3 (alias `.d`)                                          |
| `.dl link`                 | Download otomatis dari TikTok, Instagram, YouTube, Facebook, X, Pinterest, SoundCloud |
| `.tt` `.ig` `.yt` `.ytmp3` | Download khusus per platform                                                          |
| `.ocr`                     | Baca teks dari gambar                                                                 |
| `.qr teks`                 | Bikin QR code                                                                         |
| `.kalkulator hitungan`     | Hitung (`+ - * / ^ %` dan kurung)                                                     |
| `.limit`                   | Cek sisa kuota download hari ini                                                      |
| `.id`                      | Lihat ID dan status akses kamu                                                        |
| `.ping`                    | Cek bot hidup                                                                         |

Opsi tambahan stiker: `.s 5` (5 detik pertama), `.s contain` (tanpa crop), `.brat putih teks` (latar putih).

## Perintah admin

Hanya owner dan orang yang diberi akses admin. Ketik `.menuadmin` untuk melihat semuanya lengkap dengan contoh, jadi tidak perlu dihafal.

| Perintah                       | Fungsi                                                   |
| ------------------------------ | -------------------------------------------------------- |
| `.addakses` / `.delakses`      | Beri atau cabut akses satu orang                         |
| `.addgrup` / `.delgrup`        | Beri atau cabut akses satu grup (jalankan di dalam grup) |
| `.listakses`                   | Lihat daftar akses                                       |
| `.ban` / `.unban` / `.banlist` | Blokir orang dari bot                                    |
| `.antidelete on/off`           | Tampilkan pesan yang dihapus di chat ini                 |
| `.vv`                          | Buka foto/video sekali-lihat (reply pesannya)            |
| `.status`                      | Lihat RAM, uptime, antrean, ukuran folder temp           |
| `.clean`                       | Bersihkan file sementara sekarang                        |

Khusus owner: `.addadmin`, `.deladmin`, `.listadmin`, `.mode public/private`.

Cara menentukan orang untuk perintah akses, admin, dan ban: ketik nomornya (`08123456789`), reply pesannya, tag orangnya, atau kirim kontaknya dengan caption perintah.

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
node index.js
```

Saat pertama jalan, bot minta nomor WhatsApp (format `628xxx`) lalu menampilkan kode pairing. Masukkan di WhatsApp: Perangkat tertaut, Tautkan dengan nomor telepon. Sesi tersimpan di folder `auth`.

Supaya bot tidak mati saat layar HP terkunci, jalankan `termux-wake-lock` dan matikan penghematan baterai untuk Termux. Hentikan bot dengan Ctrl+C, bukan Ctrl+Z.

## Konfigurasi

Semua ada di `config.js`.

| Nama                                     | Isi                                                                                   |
| ---------------------------------------- | ------------------------------------------------------------------------------------- |
| `BOT_NAME`                               | Nama bot di menu                                                                      |
| `OWNER`                                  | Nomor owner (format `628xxx`), boleh lebih dari satu                                  |
| `PREFIX`, `PREFIXES`                     | Awalan untuk tampilan menu, dan daftar awalan yang dikenali                           |
| `DEFAULT_MODE`                           | `private` atau `public` (dipakai sebelum pernah diatur lewat `.mode`)                 |
| `NOTIF_NO_ACCESS`                        | Kirim pemberitahuan "belum punya akses" di chat pribadi                               |
| `PACKNAME`, `AUTHOR`                     | Nama pack dan author stiker                                                           |
| `MAX_VIDEO_SECONDS`, `MAX_AUDIO_SECONDS` | Durasi maksimal video dan audio stiker                                                |
| `MAX_WEBP_BYTES`                         | Batas ukuran stiker animasi                                                           |
| `SOUND_WRAP`, `SOUND_SIDECAR`            | Pengaturan stiker bersuara (lihat bagian bawah)                                       |
| `MAX_DOWNLOAD_MB`                        | Batas ukuran download                                                                 |
| `MAX_PLAY_MINUTES`                       | Durasi maksimal lagu untuk `.play`                                                    |
| `DAILY_LIMIT`                            | Kuota download per orang per hari (`0` = tanpa batas). Owner dan admin tidak dibatasi |
| `QUEUE_MAX`, `USER_QUEUE_MAX`            | Panjang antrean maksimal, dan jumlah permintaan yang boleh antre per orang            |
| `JOB_TIMEOUT_SEC`                        | Batas waktu satu proses                                                               |
| `TEMP_MAX_AGE_MIN`, `CLEAN_INTERVAL_MIN` | Umur file temp sebelum dihapus, dan jarak pembersihan otomatis                        |
| `TIMEZONE`                               | Zona waktu untuk reset kuota harian                                                   |
| `COOKIES_FILE`                           | File cookies (format Netscape) untuk konten yang butuh login, opsional                |
| `FONT_FILE`                              | Font untuk `.brat` dan `.smeme`, opsional                                             |
| `USE_PAIRING_CODE`                       | `true` pakai kode pairing, `false` pakai QR                                           |

## Akses bot

Bot berjalan di mode `private`: yang boleh memakai hanya owner, admin, orang yang diberi akses, dan anggota grup yang diberi akses. Selain itu bot diam saja (di chat pribadi bot membalas pemberitahuan sekali per 10 menit). Orang yang diblokir dengan `.ban` tidak pernah dibalas, walau mode `public`.

Orang yang diberi akses bisa memakai bot di chat pribadi maupun grup mana pun. Anggota grup yang diberi akses bisa memakai bot hanya di grup itu. Daftar tersimpan di `data/access.json`.

Kalau perintah owner ditolak padahal nomormu sudah di `OWNER`, ketik `.id`. WhatsApp kadang memakai ID khusus (`@lid`) selain nomor telepon, jadi tambahkan angka yang muncul di `.id` ke daftar `OWNER`.

## Antrean dan kuota

Perintah yang berat (stiker, download, OCR) dikerjakan satu per satu. Kalau bot sedang sibuk, permintaan masuk antrean dan pengguna diberi tahu posisinya. Satu orang maksimal punya `USER_QUEUE_MAX` permintaan di antrean.

Perintah download memakai kuota harian. Kuota dihitung hanya kalau download berhasil.

## Stiker bersuara

Stiker bersuara di WhatsApp terdiri dari dua file yang diunggah terpisah (WebP animasi dan audio Ogg Opus), lalu disatukan dalam satu pesan. Baileys belum punya field audio untuk stiker, jadi bot menambahkannya sendiri saat pesan di-encode (lihat `lib/soundSticker.js`). Suara baru terdengar kalau WhatsApp penerima sudah mendapat fitur ini.

Kalau stiker terkirim tapi tidak ada ikon speaker atau suaranya tidak bunyi, coba:

```
.sa plain
.sa nosc
.sa next
.sa plain nosc
```

Opsi yang berhasil bisa dijadikan default lewat `SOUND_WRAP` dan `SOUND_SIDECAR`. `.sa separate` memaksa mode lama (stiker lalu VN terpisah). Kalau pengiriman asli error, bot otomatis memakai mode lama dan memberi tahu.

## Font untuk .brat dan .smeme

Bot mencari font otomatis (di Android biasanya ada di `/system/fonts`). Kalau muncul pesan font tidak ditemukan, taruh satu file font `.ttf` di `assets/font.ttf`. Pakai nama file tanpa spasi.

## Antidelete dan sekali-lihat

Dua fitur ini hanya untuk admin dan mati secara bawaan. `.antidelete on` dinyalakan per chat dan hanya bisa menampilkan pesan yang masuk saat bot sedang aktif. `.vv` bekerja kalau WhatsApp mengirim media sekali-lihat ke bot, dan itu tidak selalu terjadi. Karena menyangkut privasi, sebaiknya beri tahu anggota grup kalau antidelete diaktifkan.

## Masalah umum

**`Menunggu pesan ini...` di WhatsApp**
Sesi enkripsi tidak sinkron. Keluarkan perangkat bot di WhatsApp (Perangkat tertaut), lalu:

```
pkill -9 -f node
rm -rf auth
node index.js
```

Tautkan ulang dan tunggu beberapa detik sebelum kirim perintah. Hindari menguji bot di chat ke diri sendiri kalau akun yang sama tertaut di beberapa perangkat.

**Download gagal**
Update yt-dlp: `pip install -U yt-dlp`. Konten private atau yang butuh login tidak bisa diunduh kecuali `cookies.txt` disediakan.

**`ffmpeg: command not found` atau `tesseract` tidak ditemukan**
`pkg install ffmpeg tesseract`. Untuk bahasa Indonesia di OCR, pasang data bahasa `ind` untuk tesseract. Tanpa itu, OCR memakai bahasa Inggris.

**`.brat` atau `.smeme` error soal drawtext**
Build ffmpeg tanpa dukungan font. Coba `pkg reinstall ffmpeg`.

## Struktur

```
index.js              koneksi dan router perintah
config.js             pengaturan
lib/cmd/              daftar perintah (stiker, download, alat, admin, menu)
lib/access.js         data dan pengecekan akses
lib/queue.js          antrean proses
lib/limit.js          kuota harian
lib/system.js         status dan pembersih temp
lib/media.js          konversi stiker, audio, gambar (ffmpeg)
lib/textSticker.js    stiker brat dan meme
lib/soundSticker.js   pengiriman stiker bersuara
lib/downloader.js     download lewat yt-dlp
lib/antidelete.js     tampilkan pesan yang dihapus
```

## Catatan

Baileys adalah library tidak resmi dan WhatsApp bisa memblokir nomor yang dipakai untuk bot. Sebaiknya pakai nomor cadangan. Jangan commit folder `auth` karena berisi sesi login, dan tambahkan `data/`, `temp/`, serta `cookies.txt` ke `.gitignore`.
