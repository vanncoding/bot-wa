# VANN BOT WA

Bot WhatsApp berbasis Baileys yang jalan di Termux. Bisa bikin stiker (termasuk stiker bersuara), download lagu dan video dari berbagai sosmed, plus beberapa alat bantu. Akses bot bisa dibatasi per orang atau per grup.

## Perintah untuk pengguna

Ketik `.menu` di chat untuk melihat daftar lengkap, `.menu play` untuk cara pakai satu perintah, dan `.panduan` untuk panduan singkat. Awalan `!` juga bisa dipakai (misalnya `!d pamit tulus`).

| Perintah | Fungsi |
| --- | --- |
| `.s` | Foto atau video jadi stiker |
| `.sa` | Video jadi stiker bersuara |
| `.smeme atas\|bawah` | Stiker dengan teks meme (foto atau video) |
| `.brat teks` | Teks jadi stiker gaya brat |
| `.take pack\|author` | Ganti nama pack stiker (reply stiker) |
| `.toimg` | Stiker jadi gambar PNG |
| `.tomp3` | Video jadi audio MP3 |
| `.play judul artis` | Cari lagu dan kirim sebagai MP3 (alias `.d`) |
| `.dl link` | Download otomatis dari TikTok, Instagram, YouTube, Facebook, X, Pinterest, SoundCloud |
| `.tt` `.ig` `.yt` `.ytmp3` | Download khusus per platform |
| `.ocr` | Baca teks dari gambar |
| `.qr teks` | Bikin QR code |
| `.kalkulator hitungan` | Hitung (`+ - * / ^ %` dan kurung) |
| `.limit` | Cek sisa kuota download hari ini |
| `.id` | Lihat ID dan status akses kamu |
| `.ping` | Cek bot hidup |

Opsi tambahan stiker: `.s 5` (5 detik pertama), `.s contain` (tanpa crop), `.brat putih teks` (latar putih).

## Perintah admin

Hanya owner dan orang yang diberi akses admin. Ketik `.menuadmin` untuk melihat semuanya lengkap dengan contoh, jadi tidak perlu dihafal.

| Perintah | Fungsi |
| --- | --- |
| `.addakses` / `.delakses` | Beri atau cabut akses satu orang |
| `.addgrup` / `.delgrup` | Beri atau cabut akses satu grup (jalankan di dalam grup) |
| `.listakses` | Lihat daftar akses |
| `.ban` / `.unban` / `.banlist` | Blokir orang dari bot |
| `.antidelete on/off` | Tampilkan ulang pesan yang dihapus di chat ini |
| `.antiviewonce on/off` | Tampilkan otomatis foto/video sekali-lihat di chat ini |
| `.vv` | Buka satu foto/video sekali-lihat secara manual (reply pesannya) |
| `.maintenance on/off` | Mode perbaikan: bot menolak perintah pengguna dengan pesan khusus |
| `.status` | Lihat RAM, uptime, antrean, ukuran folder temp |
| `.clean` | Bersihkan file sementara sekarang |

Khusus owner: `.addadmin`, `.deladmin`, `.listadmin`, `.mode public/private`, dan versi semua chat untuk antidelete dan antiviewonce (`.antidelete semua on`).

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

| Nama | Isi |
| --- | --- |
| `BOT_NAME` | Nama bot di menu |
| `OWNER` | Nomor owner (format `628xxx`), boleh lebih dari satu |
| `PREFIX`, `PREFIXES` | Awalan untuk tampilan menu, dan daftar awalan yang dikenali |
| `DEFAULT_MODE` | `private` atau `public` (dipakai sebelum pernah diatur lewat `.mode`) |
| `NOTIF_NO_ACCESS` | Kirim pemberitahuan "belum punya akses" di chat pribadi |
| `PACKNAME`, `AUTHOR` | Nama pack dan author stiker |
| `MAX_VIDEO_SECONDS`, `MAX_AUDIO_SECONDS` | Durasi maksimal video dan audio stiker |
| `MAX_WEBP_BYTES` | Batas ukuran stiker animasi |
| `SOUND_WRAP`, `SOUND_SIDECAR` | Pengaturan stiker bersuara (lihat bagian bawah) |
| `MAX_DOWNLOAD_MB` | Batas ukuran download |
| `MAX_PLAY_MINUTES` | Durasi maksimal lagu untuk `.play` |
| `DAILY_LIMIT` | Kuota download per orang per hari (`0` = tanpa batas). Owner dan admin tidak dibatasi |
| `QUEUE_MAX`, `USER_QUEUE_MAX` | Panjang antrean maksimal, dan jumlah permintaan yang boleh antre per orang |
| `JOB_TIMEOUT_SEC` | Batas waktu satu proses |
| `TEMP_MAX_AGE_MIN`, `CLEAN_INTERVAL_MIN` | Umur file temp sebelum dihapus, dan jarak pembersihan otomatis |
| `TIMEZONE` | Zona waktu untuk reset kuota harian |
| `NOTIFY_OWNER` | Kirim notifikasi status bot ke nomor owner |
| `WARN_RAM_FREE_PERCENT`, `WARN_RSS_MB`, `WARN_TEMP_MB` | Batas peringatan RAM HP, RAM bot, dan folder temp |
| `DEVICE_PROFILE` | `ubuntu` (perangkat desktop, bawaan) atau `android` (lihat bagian foto sekali-lihat) |
| `HEARTBEAT_URL`, `HEARTBEAT_MIN` | Alamat untuk ping berkala ke layanan pemantau (kosongkan kalau tidak dipakai) |
| `PROFILE_STATUS` | Ubah info (About) akun bot jadi aktif/offline otomatis (lihat catatan di bawah) |
| `COOKIES_FILE` | File cookies (format Netscape) untuk konten yang butuh login, opsional |
| `FONT_FILE` | Font untuk `.brat` dan `.smeme`, opsional |
| `USE_PAIRING_CODE` | `true` pakai kode pairing, `false` pakai QR |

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

## Pesan dihapus dan foto/video sekali-lihat

Dua fitur ini hanya bisa diatur admin dan mati secara bawaan.

- `.antidelete on` menampilkan ulang pesan yang dihapus di chat itu. Hanya pesan yang masuk saat bot sedang aktif yang bisa ditampilkan.
- `.antiviewonce on` menampilkan otomatis foto/video sekali-lihat yang dikirim di chat itu. Tidak dijamin berhasil karena WhatsApp tidak selalu mengirim media sekali-lihat ke bot. Untuk satu pesan saja, reply pesannya dengan `.vv`.
- Owner bisa menyalakannya untuk semua chat sekaligus: `.antidelete semua on`, `.antiviewonce semua on`.
- Status kedua fitur selalu terlihat oleh semua orang di bagian "Status di chat ini" pada `.menu`. Beri tahu anggota grup kalau fitur ini dinyalakan, karena menyangkut privasi mereka.

## Notifikasi dan status bot

Nomor di `OWNER` otomatis mendapat pesan dari bot untuk:

- bot menyala, dan bot tersambung kembali setelah putus lebih dari satu menit
- bot dimatikan dengan Ctrl+C atau `kill` (bot yang di-kill paksa atau mati karena HP mati tidak bisa memberi kabar)
- error yang tidak tertangani (maksimal sekali per jam untuk error yang sama)
- peringatan RAM HP menipis, RAM bot terlalu besar, atau folder temp membengkak (maksimal sekali per jam)

Untuk pengguna, ada mode perbaikan: `.maintenance on Update dulu, balik jam 8` membuat bot menjawab pesan itu ke siapa pun yang mencoba memakai bot (maksimal sekali per 5 menit per chat). Owner dan admin tetap bisa memakai bot. Matikan dengan `.maintenance off`. Statusnya juga tampil di `.menu` dan `.status`.

Kalau bot mati total (HP mati, Termux tertutup, internet putus), bot tidak bisa mengabari sendiri. Untuk itu isi `HEARTBEAT_URL` dengan alamat ping dari layanan pemantau (misalnya healthchecks.io atau Uptime Kuma). Bot mengirim ping tiap `HEARTBEAT_MIN` menit, dan layanan itulah yang memberi peringatan ke email atau Telegram kalau ping berhenti.

`PROFILE_STATUS: true` mengubah info (About) akun bot menjadi "aktif" saat menyala dan "offline" saat dimatikan secara normal. Jangan dinyalakan kalau bot berjalan di nomor pribadimu, karena info akunmu ikut berubah.

## Foto sekali-lihat tidak muncul

Kalau `.antiviewonce` atau `.vv` hanya menjawab bahwa pesannya kosong, artinya WhatsApp tidak mengirim isi media sekali-lihat ke bot. Itu terjadi kalau bot tertaut sebagai perangkat desktop atau browser (profil `ubuntu`, bawaan), sama seperti WhatsApp Web yang tidak bisa membuka foto sekali-lihat.

Dari laporan di repo Baileys, yang menentukan adalah identitas perangkat yang dikirim bot saat **menautkan**. Pada pengujian di laporan itu, identitas desktop menghasilkan amplop kosong dan identitas Android menghasilkan media utuh. Beberapa fork Baileys menulis hal yang sama (WhatsApp hanya mengirim media sekali-lihat ke perangkat tertaut Android). Ini bukan dokumentasi resmi WhatsApp dan hasilnya bisa berbeda per akun.

Cara mencoba (disarankan di cabang terpisah supaya bot yang sudah jalan tetap aman):

1. `git checkout -b perangkat-android`
2. Pakai Baileys 7: `npm install @whiskeysockets/baileys@7.0.0-rc14`. Versi 6.7 selalu mengirim identitas web, jadi tidak ada gunanya mengubah profil di versi itu.
3. Di `config.js`, ubah `DEVICE_PROFILE` menjadi `"android"`.
4. Di WhatsApp, buka Perangkat tertaut dan keluarkan perangkat bot yang lama.
5. Di Termux: `pkill -9 -f node`, `rm -rf auth`, `node index.js`, lalu tautkan ulang dengan kode pairing.
6. Cek dengan `.device`, lalu minta orang lain mengirim foto sekali-lihat ke grup yang `.antiviewonce`-nya sudah menyala.

Kalau pairing gagal atau tidak ada kode yang muncul, kembalikan `DEVICE_PROFILE` ke `"ubuntu"` dan ke Baileys 6.7 (`git checkout main && npm install`), lalu tautkan ulang. Akun WhatsApp Business bisa menolak identitas Android biasa.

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
lib/antidelete.js     tampilkan pesan dihapus dan media sekali-lihat
lib/notify.js         notifikasi status ke owner dan pemantauan sumber daya
```

## Catatan

Baileys adalah library tidak resmi dan WhatsApp bisa memblokir nomor yang dipakai untuk bot. Sebaiknya pakai nomor cadangan. Jangan commit folder `auth` karena berisi sesi login, dan tambahkan `data/`, `temp/`, serta `cookies.txt` ke `.gitignore`.
