# VANN BOT WA

Bot WhatsApp berbasis Baileys yang jalan di Termux. Bisa bikin stiker (termasuk stiker bersuara) dan download video/audio dari TikTok, Instagram, dan YouTube.

## Fitur

| Perintah          | Fungsi                         |
| ----------------- | ------------------------------ |
| `.sa`             | Video jadi stiker bersuara     |
| `.s` / `.sticker` | Foto atau video jadi stiker    |
| `.toimg`          | Stiker jadi gambar PNG         |
| `.tomp3`          | Video jadi audio MP3           |
| `.tt <link>`      | Download video TikTok          |
| `.ig <link>`      | Download video/Reels Instagram |
| `.yt <link>`      | Download video YouTube         |
| `.ytmp3 <link>`   | Download audio YouTube         |
| `.menu`           | Daftar perintah                |
| `.ping`           | Cek bot hidup                  |
| `.id`             | Lihat ID dan status akses kamu |

Perintah stiker bisa dipakai dengan mengirim media berikut caption perintahnya, atau dengan reply ke media yang sudah ada.

Opsi tambahan untuk `.s` dan `.sa`:

- `.sa 5` ambil 5 detik pertama
- `.sa contain` tanpa crop
- `.sa 5 contain` gabungan keduanya

Maksimal durasi mengikuti `MAX_VIDEO_SECONDS` di `config.js`.

## Instalasi di Termux

Pakai Termux dari F-Droid.

```
pkg update && pkg upgrade -y
pkg install nodejs-lts ffmpeg git python -y
pip install -U yt-dlp
```

Clone dan install:

```
git clone https://github.com/vanncoding/bot-wa.git
cd bot-wa
npm install
```

Jalankan:

```
node index.js
```

Saat pertama jalan, bot minta nomor WhatsApp (format `628xxx`) lalu menampilkan kode pairing. Masukkan kodenya di WhatsApp: Perangkat tertaut, Tautkan dengan nomor telepon. Sesi tersimpan di folder `auth`, jadi tidak perlu tautkan ulang.

Supaya bot tidak mati saat layar HP terkunci:

```
termux-wake-lock
```

Dan matikan penghematan baterai untuk Termux di pengaturan Android.

## Konfigurasi

Semua ada di `config.js`.

| Nama                 | Isi                                                                       |
| -------------------- | ------------------------------------------------------------------------- |
| `PREFIX`             | Awalan perintah                                                           |
| `OWNER`              | Nomor owner (format `628xxx`), boleh lebih dari satu                      |
| `DEFAULT_MODE`       | `private` atau `public` (dipakai kalau belum pernah diatur lewat `.mode`) |
| `NOTIF_NO_ACCESS`    | Kirim pemberitahuan "belum punya akses" di chat pribadi                   |
| `PACKNAME`, `AUTHOR` | Nama pack dan author stiker                                               |
| `MAX_VIDEO_SECONDS`  | Durasi maksimal video stiker                                              |
| `MAX_AUDIO_SECONDS`  | Durasi maksimal audio stiker bersuara                                     |
| `MAX_WEBP_BYTES`     | Batas ukuran stiker animasi                                               |
| `MAX_DOWNLOAD_MB`    | Batas ukuran download                                                     |
| `USE_PAIRING_CODE`   | `true` pakai kode pairing, `false` pakai QR                               |
| `SOUND_WRAP`         | `wrapped` atau `plain`                                                    |
| `SOUND_SIDECAR`      | `prev`, `next`, atau `off`                                                |

## Akses bot

Secara bawaan bot berjalan di mode `private`: yang boleh memakai hanya owner, orang yang diberi akses, dan anggota grup yang diberi akses. Selain itu bot diam saja (di chat pribadi bot membalas pemberitahuan sekali per 10 menit). Isi nomor owner di `OWNER` pada `config.js` sebelum menjalankan bot.

Perintah berikut khusus owner:

| Perintah                         | Fungsi                                         |
| -------------------------------- | ---------------------------------------------- |
| `.addakses`                      | Beri akses ke satu orang                       |
| `.delakses`                      | Cabut akses satu orang                         |
| `.addgrup`                       | Beri akses ke grup (jalankan di dalam grupnya) |
| `.delgrup`                       | Cabut akses grup                               |
| `.listakses`                     | Lihat mode, daftar orang, dan daftar grup      |
| `.mode public` / `.mode private` | Buka untuk semua atau batasi                   |

Orang yang diberi akses bisa memakai bot di chat pribadi maupun di grup mana pun. Anggota grup yang diberi akses bisa memakai bot hanya di grup itu.

Cara menentukan orang untuk `.addakses` dan `.delakses`:

- ketik nomornya: `.addakses 081234567890`
- reply pesan orangnya
- tag orangnya
- kirim kontaknya dengan caption `.addakses`

Daftar akses tersimpan di `data/access.json`.

Kalau perintah owner ditolak padahal nomormu sudah di `OWNER`, ketik `.id`. WhatsApp kadang memakai ID khusus (`@lid`) selain nomor telepon, jadi tambahkan angka yang muncul di `.id` ke daftar `OWNER`.

## Stiker bersuara

Stiker bersuara di WhatsApp terdiri dari dua file yang diunggah terpisah (WebP animasi dan audio Ogg Opus), lalu disatukan dalam satu pesan. Baileys belum punya field audio untuk stiker, jadi bot menambahkannya sendiri saat pesan di-encode (lihat `lib/soundSticker.js`).

Suara baru terdengar kalau WhatsApp penerima sudah mendapat fitur stiker bersuara.

Kalau stiker terkirim tapi tidak ada ikon speaker atau suaranya tidak bunyi, coba opsi ini langsung di perintah:

```
.sa plain
.sa nosc
.sa next
.sa plain nosc
```

Opsi yang berhasil bisa dijadikan default lewat `SOUND_WRAP` dan `SOUND_SIDECAR`. Untuk memaksa mode lama (stiker lalu VN terpisah) pakai `.sa separate`.

Kalau pengiriman stiker bersuara error, bot otomatis kirim stiker biasa ditambah VN dan memberi tahu lewat chat.

## Masalah umum

**`Menunggu pesan ini...` di WhatsApp**
Sesi enkripsi tidak sinkron. Keluarkan perangkat bot di WhatsApp (Perangkat tertaut), lalu:

```
pkill -f node
rm -rf auth
node index.js
```

Tautkan ulang dan tunggu beberapa detik sebelum kirim perintah.

**Download YouTube gagal**
Update yt-dlp: `pip install -U yt-dlp`.

**Download Instagram gagal**
Sebagian konten Instagram butuh login. Link private tidak bisa diunduh.

**`ffmpeg: command not found`**
`pkg install ffmpeg`.

**Bot membalas "Antrean penuh"**
Bot memproses satu perintah dalam satu waktu. Tunggu sampai selesai.

## Struktur

```
index.js            koneksi dan daftar perintah
config.js           pengaturan
lib/media.js        konversi stiker, audio, gambar (ffmpeg)
lib/downloader.js   download lewat yt-dlp
lib/soundSticker.js pengiriman stiker bersuara
lib/access.js       data dan pengecekan akses
lib/accessCommands.js perintah owner untuk akses
```

## Catatan

Baileys adalah library tidak resmi dan WhatsApp bisa memblokir nomor yang dipakai untuk bot. Sebaiknya pakai nomor cadangan. Jangan commit folder `auth` karena berisi sesi login, dan tambahkan `data/` ke `.gitignore` karena berisi daftar nomor.
