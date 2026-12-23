# Percobaan APK Android (Jalur WebView + Capacitor)

Status: **teruji di ponsel pemilik** (2026-11-25). Percobaan dimulai 2026-11-19; daftar uji bagian 4 dinyatakan lolos semua oleh pemilik, kecuali perintah suara yang sengaja ditutup di APK (poin 6). Pemilik tidak mencatat rincian (jenis ponsel, versi Android dan WebView, lama muat model, ukuran APK), jadi angka-angka itu belum ada di dokumen ini. Keputusan dan alasannya ada di `DECISIONS.md` (2026-11-19).

## 1. Apa ini
Aplikasi web yang sama dibungkus Capacitor menjadi APK Android. Seluruh berkas web **dan model Tilawa ikut di dalam APK** (mode `local`; 1.0 di `main`, Tilawa 2 di cabang `tilawa-v2`), jadi tidak ada unduhan model dan tidak ada risiko cache terhapus. Kode aplikasi tidak diubah; hanya ditambahkan:
- `capacitor.config.json` (nama aplikasi, ID paket `com.sayahafidz.quranhandsfree`, folder web `dist`, skema `https`).
- `.github/workflows/android-apk.yml` (alur kerja GitHub Actions, dijalankan manual).
- Folder `android/` **tidak masuk Git** (`.gitignore`); dibuat ulang oleh alur kerja tiap build.
- Capacitor (`@capacitor/*@6`) dipasang hanya di dalam alur kerja dengan `--no-save`, jadi `package.json` dan `package-lock.json` tidak berubah dan build Cloudflare tidak terpengaruh.
- **Ikon aplikasi** (sejak 2026-12-04): ikon Android jadi ada di `assets/android-res/` (ikon biasa, bulat, dan lapisan depan ikon adaptif untuk lima kepadatan layar, plus warna latar `#0b3b32`). Langkah "Pasang ikon aplikasi" di `android-apk.yml` menyalinnya ke proyek Android yang baru dibuat (setelah `cap add android`, sebelum `cap sync`) dan menggagalkan build bila ada berkas yang tidak ditemukan. Tanpa unduhan atau alat tambahan. Sumbernya `assets/logo-original.png` (logo pemilik, tidak diubah); semua ikon dibuat ulang dengan `python3 scripts/make-icons.py` (butuh Pillow dan numpy). **Belum terbukti di ponsel**: langkah ini baru berjalan saat Actions dijalankan; cek apakah ikon di layar utama dan daftar aplikasi sudah logo buku terbuka dengan tiga garis emas, dan apakah bentuk bulat dan kotak tumpul di launcher tidak memotong logo. Layar pembuka (splash) Capacitor belum diubah.

## 2. Cara membangun APK
1. Di GitHub buka repo, tab **Actions**, pilih **Build Android APK**, tekan **Run workflow**.
2. Pilih model: `lite` (25 MB, untuk ponsel dengan RAM kecil), `full` (68 MB), atau `both` (dua APK).
3. Tunggu sampai hijau (beberapa menit). Buka hasil run, bagian **Artifacts**, unduh `quran-handsfree-apk-lite` dan/atau `quran-handsfree-apk-full` (berkas zip berisi APK; hasil disimpan 7 hari).
4. Ekstrak zip, kirim APK ke ponsel, lalu pasang (izinkan "Pasang aplikasi dari sumber tidak dikenal" untuk aplikasi yang membukanya).
5. Ini APK **debug** (pilihan `sign` = `no`, bawaan): tidak untuk Play Store, tetapi cukup untuk uji. Tanda tangan debug berbeda di tiap build, jadi APK debug yang baru bisa gagal menimpa yang lama; uninstall dulu. Untuk APK yang dibagikan, pakai APK bertanda tangan (bagian 6).

Bila build gagal, buka langkah yang merah di halaman run, salin log-nya, dan kirimkan untuk diperbaiki.

## 3. Pilihan model
- **HP Anda**: `full` (sama seperti yang berjalan di Cloudflare).
- **HP dengan RAM kecil** (misalnya HP yang gagal dengan "failed to allocate a buffer of size 67759744"): `lite`. Kegagalan itu soal RAM saat model dimuat, bukan soal cache, jadi membundel `full` di APK tidak menolong.
- Di APK (mode `local`) **tidak ada cadangan otomatis** ke `lite` (cadangan hanya untuk mode `remote`; `DECISIONS.md` 2026-11-17). Tier ditentukan saat build.
- Ketepatan `lite` belum terukur.

## 4. Daftar uji di ponsel
Hasil 2026-11-25: semua poin lolos menurut pemilik (poin 6 sengaja berbeda di APK). Daftar ini tetap dipakai sebagai uji ulang untuk APK berikutnya.
Catat jenis ponsel, versi Android, dan versi Android System WebView (Pengaturan, Aplikasi).
1. Pasang, lalu buka dalam **mode pesawat sejak awal**: halaman persiapan model selesai tanpa internet dan model siap. Catat lama muatnya.
2. Izin mikrofon muncul dan bacaan terdeteksi (coba Al-Ikhlas).
3. Layar tetap menyala saat mendengarkan (Wake Lock di WebView belum terbukti).
4. Bookmark dan "terakhir dibaca" tetap ada setelah aplikasi ditutup dan dibuka lagi.
5. Kartu Navigasi Quran (pemilih surat/ayat/juz) berfungsi. Kotak ketik perintah ada di kartu perintah suara, yang di APK disembunyikan (poin 6); di Web tetap berfungsi.
6. Tab Cari: kartu **Navigasi Perintah Suara** tidak tampil, diganti kartu "sedang dalam perbaikan" (sejak 2026-11-25; Web Speech API tidak berfungsi di WebView). Di versi Web kartu suara tetap tampil. Pemilih surat/ayat/juz tetap berfungsi di APK.
7. Bila gagal memuat model: salin pesan error yang tampil.
8. Tata letak baru (branch `ui-app-layout`): tab Beranda/Cari/Info; **Mulai membaca** menyalakan mikrofon; **Kembali** di layar baca menghentikan pendengaran; ikon bookmark di tiap ayat menyimpan tanpa menghentikan bacaan.
9. **Tombol kembali Android** di layar baca: harus kembali ke tab asal dan menghentikan mikrofon, bukan menutup aplikasi. Dari tab Cari/Info tombol kembali ke Beranda; dari Beranda menutup aplikasi. Setelah keluar dari layar baca pastikan indikator mikrofon Android mati. Di tab Info baris "Tombol kembali" menunjukkan apakah plugin terpasang (diagnosis). Catat bila ada yang berbeda.
10. **Catatan bacaan**: bila status "Menunggu ayat berikutnya" muncul padahal kata terakhir belum dibaca, segera buka tab Info, buka "Catatan bacaan (untuk diagnosis)", tekan **Salin catatan**, lalu tempelkan ke pengembang bersama keterangan ayat dan kata mana yang belum Anda baca.

## 5. Hal yang belum pasti
- Alur kerja sudah dijalankan dan menghasilkan APK yang terpasang dan teruji di ponsel pemilik (2026-11-25), termasuk izin mikrofon di WebView (bacaan terdeteksi). Versi Java 17 dan Capacitor 6 terbukti bisa dipakai.
- Ukuran APK diperkirakan sekitar 90 sampai 110 MB untuk `full` (belum terukur); batas simpanan artifact paket Free 500 MB.
- Perintah suara offline di APK membutuhkan langkah terpisah (plugin pengenal suara Android), dengan persetujuan tersendiri. Prioritas rendah (pemilik, 2026-11-25): untuk sementara kartunya disembunyikan di APK. Analisis opsi ada di `DECISIONS.md` 2026-11-25 (Perintah Suara di APK).
- Service worker tetap terdaftar di dalam APK; efeknya belum diamati. Tidak mengganggu asetnya, karena semua berasal dari dalam aplikasi.
- Push berkas `.github/workflows/` dari sesi pengembangan bisa ditolak GitHub (izin token). Bila terjadi, berkas ditambahkan lewat web GitHub (Add file).

## 6. APK bertanda tangan (sejak 2026-12-17)
APK yang dibagikan ke orang lain ditandatangani **satu kunci tetap milik pemilik**. Dengan kunci yang sama dan `versionCode` yang naik, APK baru **menimpa** yang lama tanpa uninstall. Kunci ini tidak ada di repo dan tidak boleh hilang: kalau hilang, semua pengguna harus uninstall dan memasang ulang (kunci tidak bisa diganti sesudah APK beredar).

**Kunci (sekali saja, di PC pemilik, di luar repo).** Dibuat dengan `keytool -genkeypair -v -keystore quran-handsfree.jks -alias qhf -keyalg RSA -keysize 2048 -validity 10000 -storetype PKCS12` (JDK 17). Di PKCS12 kata sandi kunci sama dengan kata sandi berkas. Catat baris **SHA256** dari `keytool -list -v -keystore quran-handsfree.jks`. Berkas `.jks` dicadangkan minimal di dua tempat terpisah (bukan hanya satu drive); kata sandinya di pengelola kata sandi, tidak di tempat yang sama dengan berkasnya. `.gitignore` menolak `*.jks` dan `*.keystore`.

**Empat rahasia GitHub** (Settings, Secrets and variables, Actions): `QHF_KEYSTORE_BASE64` (isi berkas `.jks` dalam base64; di PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("D:\AI\keys\quran-handsfree.jks")) | Set-Clipboard`, lalu tempel; jalur harus lengkap), `QHF_KEYSTORE_PASSWORD`, `QHF_KEY_ALIAS` (`qhf`), `QHF_KEY_PASSWORD` (sama dengan kata sandi berkas).

**Membangun.** Actions, **Build Android APK**, Run workflow: pilih model (`lite`, `full`, atau `both`) dan **sign = yes**. Hasilnya artifact `quran-handsfree-apk-<tier>-signed` berisi `quran-handsfree-<tier>-signed.apk` (disimpan 7 hari; simpan sendiri salinannya). Alur kerja: periksa rahasia (berhenti dengan pesan jelas bila ada yang kosong), atur `versionCode` = nomor run dan `versionName` = `1.0.<nomor run>`, `assembleRelease`, `zipalign`, `apksigner sign`, `apksigner verify` dan cetak **certificate SHA-256 digest**. Cocokkan angka itu dengan SHA256 yang dicatat (tanpa titik dua, huruf besar atau kecil sama saja); bila berbeda, kunci yang dipakai bukan yang dimaksud. Berkas kunci ditulis ke folder sementara runner, dihapus walau build gagal, dan tidak ikut diunggah. Kata sandi hanya lewat variabel lingkungan, tidak di baris perintah.

**Catatan**
- APK bertanda tangan **tidak bisa menimpa APK debug lama**: pemasangan pertama perlu uninstall dulu (data aplikasi seperti bookmark ikut hilang). Sesudahnya, pembaruan menimpa langsung.
- `versionCode` memakai nomor run alur kerja. Jangan mengganti nama atau membuat ulang alur kerja ini (nomor run akan mulai dari 1 lagi dan APK baru dianggap lebih lama).
- Android bisa menampilkan peringatan sumber tidak dikenal; itu normal di luar Play Store. Bukan untuk Play Store (itu butuh AAB dan akun pengembang).
- Sudah dijalankan pemilik (hasil di "Hasil uji run pertama" di bawah). Sebelumnya hanya diperiksa lewat tes teks (`test/apkSigning.test.ts`) dan YAML, bukan lewat build sungguhan. Run pertama harus dilihat pemilik (lihat "Uji run pertama" di bawah). Opsi APK `remote` (model diunduh saat pertama dibuka) belum ada dan belum diuji di WebView.
- Cek pembaruan dari dalam aplikasi belum dikerjakan (HOLD, tempat unduhan belum diputuskan).

**Uji run pertama (pemilik).** (1) Run dengan `sign=yes` dan `lite`: langkah "Periksa rahasia tanda tangan" hijau. (2) "Tanda tangani APK" hijau dan mencetak `Verifies` serta `certificate SHA-256 digest`. (3) Digest sama dengan SHA256 kunci. (4) Uninstall APK lama, pasang APK bertanda tangan, jalankan daftar uji bagian 4. (5) Jalankan lagi (run kedua), pasang **tanpa uninstall**: harus menimpa. (6) Bila gagal, salin log langkah yang merah (kata sandi tidak tercetak).

**Hasil uji run pertama (pemilik, 2026-12-17 sampai 2026-12-18).**
- Sertifikat APK cocok dengan kunci: `d9473a0fde136cecbf208a840e5e7566a9e9f2afbcecfc8ef004fd14d8e37b24` (baris `Signer #1 certificate SHA-256 digest` di log), sama untuk dua build. Jangan bandingkan dengan kolom "Digest" artifact GitHub: itu hash berkas zip, bukan sertifikat.
- Menimpa dari build lama ke build baru (A ke B) berhasil tanpa uninstall; bookmark tetap ada.
- Kembali ke build lama (B ke A) ditolak Android. Itu perilaku yang benar karena `versionCode` lebih kecil.
- Chrome menandai zip artifact "berisi virus atau malware". Itu peringatan reputasi berkas baru (false positive), bukan hasil pemindaian isi; sertifikat cocok.
