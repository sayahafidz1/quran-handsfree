# Arsitektur Aplikasi (Architecture)

## 1. Diagram Arsitektur Jalur Ganda (Dual-Path Architecture)

Aplikasi `quran-handsfree` memiliki dua jalur independen untuk menentukan posisi bacaan Al-Qur'an sebelum masuk ke mode penguncian (*Locked Position*) dan verifikasi:

```text
                     [ Pengguna / Mikrofon ]
                               │
         ┌─────────────────────┴─────────────────────┐
         │                                           │
         ▼ (Aliran Audio Bacaan)                     ▼ (Perintah Suara Navigasi)
┌───────────────────────────────┐           ┌───────────────────────────────┐
│ src/audio/ (MicrophoneCapture)│           │ src/command/ (Voice Recognizer│
│ - 16 kHz Mono Float32Array    │           │ - WebSpeech / Offline STT     │
└───────────────┬───────────────┘           └───────────────┬───────────────┘
                │                                           │ Transkrip Perintah
                ▼ (RecognitionAdapter)                      ▼
┌───────────────────────────────┐           ┌───────────────────────────────┐
│ src/recognition/tilawa/       │           │ src/command/commandParser.ts  │
│ - TilawaAdapter / V1Adapter   │           │ - Ekstraksi Surat & Nomor Ayat│
│ - Isolasi @tilawa/core        │           │ - Parser Angka Kata Bahasa ID │
└───────────────┬───────────────┘           └───────────────┬───────────────┘
                │ Worker RPC                                │
                ▼                                           ▼
┌───────────────────────────────┐           ┌───────────────────────────────┐
│ src/workers/recognition.worker│           │ src/quran/validator.ts        │
│ - onnxruntime-web (WASM)      │           │ - Metadata 114 Surat & Ayah   │
│ - Tilawa 0.4.0 atau 1.0       │           │ - Validasi Batas & Alias Surat│
└───────────────┬───────────────┘           └───────────────┬───────────────┘
                │                                           │
                │ verse_match (Discovery)                   │ { surah, ayah } (Valid)
                ┌─────────────────────┴─────────────────────┐
                │                                           │
                ▼                                           ▼
        ┌────────────────────────────────────────┐
        │ src/app/reading/ReadingSession.ts      │
        │ command target + all recognition events │
        └────────────────────┬───────────────────┘
                                      │
                                      ▼
                        ┌───────────────────────────┐
                        │ Mode Verifier (Backlog)   │
                        │ - Follow-along per kata   │
                        │ - Evaluasi ketepatan      │
                        └───────────────────────────┘
```

---

## 2. Struktur Folder & Tanggung Jawab Layer

- **`src/app/`**:
  - Menginisialisasi aplikasi, mengaitkan adapter pengenalan tilawah dan perintah suara dengan layer UI serta audio capture.
  - Menampung state/control layer `ReadingSession`, satu-satunya pemilik state machine `idle -> discovering -> locked -> tracking -> expecting_next -> tracking`, state `mismatch`/`completed`, expected/detected verse, verse match, dan word progress. Mismatch tidak pernah memajukan ayat aktif; setelah mismatch, ayat yang diharapkan tetap menjadi satu-satunya ayat yang dapat memajukan sesi sehingga pengulangan atau lompatan ayat dapat dipulihkan dengan aman. Event `verse_match` dapat memulai discovery dan mengunci ayat secara langsung ketika belum ada target manual; command manual tetap memasok target yang harus cocok.
  - Hasil `parseNavigationCommand()` dari input teks maupun voice recognizer langsung dipetakan ke `ReadingSession.start({ surah, ayah })`.
  - `ReadingSession` juga menjadi pemilik transisi kontrol hands-free (ulang, next,
    previous, stop, dan resume), tanpa coordinator baru.
  - Ayat dianggap selesai (`hasReachedVerseEnd`) saat kata terakhirnya ada di `matched_indices`; hanya setelah itu `expectedNextVerse` terisi dan ayat berikutnya dapat diikuti. Kelonggaran kurang satu kata terakhir (`acceptNextAfterMissingLastWord`) hanya lewat `word_progress` yang kata cocok pertamanya di awal ayat berikutnya (indeks ≤ `MAX_NEXT_AYAH_ENTRY_INDEX` = 2); `verse_match` saja tidak cukup. Status selesai menempel meski snapshot `matched_indices` berubah, sedangkan sorotan kata mengikuti snapshot terbaru. Cursor Tilawa yang lebih dulu masuk ayat berikutnya tidak memajukan sesi (`verse_match` menjadi `mismatch`, `word_progress` diabaikan).
  - `ReadingSession` tidak pernah memanggil engine. Ia hanya *meminta* restart discovery lewat `onDiscoveryRestart()`: sekali saat ayat terakhir sebuah surat selesai (ayat berikutnya adalah ayat 1 surat lain), dan saat basmalah (`verse_match` 1:1) terdeteksi sementara sesi menunggu ayat 1 surat berikutnya (basmalah itu bukan `mismatch`). `src/app/app.ts` menjalankan permintaan itu dengan `recognition.reset()` hanya saat sedang mendengarkan.
  - Penanda `discoveryOpen` (lihat `DECISIONS.md` 2026-11-15): setelah surat selesai, setelah `handlePause()` (10 detik tanpa event pengenalan sama sekali, dipicu `InactivityTimer` di `app.ts`), atau saat `verse_match` ber-`basmala` ayat 1, deteksi berikutnya mengunci di mana pun tanpa `mismatch`. Di dalam satu surat aturan tetap ketat.
  - Kunci hasil discovery bersifat sementara (`provisional`) sampai ayatnya selesai: koreksi engine ke ayat di surat lain (ayat kembar seperti 3:142 vs 2:214) mengunci ulang tanpa `mismatch`; lompatan dalam surat yang sama tetap `mismatch`. Setelah ayat selesai, aturan ketat berlaku. Target manual tidak pernah sementara.
  - Kata terlewat: `ReadingSession` menyimpan semua indeks kata yang pernah cocok per ayat (`seenWords`) dan mengekspos `skippedWords` (`findSkippedIndices`: indeks di bawah kata cocok terjauh yang tak pernah cocok). `getWordHighlight` memberi kelas `quran-word-skipped` (merah + garis bergelombang) yang menang atas "passed". Event `checker` Tilawa diteruskan pemeta sebagai `engine_note` (catatan bacaan) dan, untuk `omitted_word`/`skipped_passage`, sebagai `word_omission` yang diproses `ReadingSession.handleOmission` (merah saat `confirmed`, atau `suspected` setelah 1 dtk; `resolved` melepas). Kata pertama ayat aktif disorot lembut (`quran-word-next`) sebelum ada progres. Lihat `DECISIONS.md` 2026-11-23.
  - `handleRecognitionEvent()` meneruskan `verse_match` dan `word_progress` hanya ke `ReadingSession.handleEvent()`. UI membaca snapshot sesi.
  - Persiapan dan mikrofon otomatis (lihat `DECISIONS.md` 2026-11-17): `app.ts` memuat model begitu halaman dibuka (`beginPreparing()`, dengan bar loading), dan `requestListening()` menyalakan mikrofon dari Buka ayat, Buka juz, Kembali ke posisi, perintah `open`, dan `start`/`resume`. Bila model belum siap, permintaan menunggu sampai siap. Keadaan tunggu/siap/mendengarkan ada di `src/app/listenGate.ts` (murni, diuji di `test/listenGate.test.ts`). Tombol "Siapkan pengenalan" hanya dipakai sebagai "Coba lagi" setelah gagal.
  - Layar dijaga tetap menyala selama mendengarkan oleh `src/app/wakeLock.ts` (Screen Wake Lock, bagian browser disuntikkan sehingga bisa dites): diminta saat `startListening()`, dilepas saat `stopListening()`, dan diminta ulang bila halaman tampil kembali. Tidak ada UI; browser tanpa API itu tetap berjalan seperti biasa.
  - `ReadingSession.stopListening()` (Berhenti manual) membuka `discoveryOpen`: mulai mendengarkan lagi mengunci di mana pun pembaca berada, termasuk bila ada target manual. Buka ayat lalu mikrofon otomatis (tanpa Berhenti) tetap ketat.
  - Tata letak seperti aplikasi (branch `ui-app-layout`, `DECISIONS.md` 2026-11-19): empat tab (Beranda, Cari, Info, Pengaturan; Pengaturan ditambah 2026-11-25) dan satu layar baca penuh tanpa tab bar. `src/app/viewState.ts` adalah modul murni (dites di `test/viewState.test.ts`) yang menyimpan layar aktif dan tab asal layar baca; `app.ts` menampilkan/menyembunyikan `.view` di `index.html`. Beranda: tombol "Mulai membaca" (pencarian tanpa target), bookmark dan terakhir dibaca. Cari: navigasi Quran dan perintah suara. Info: status pengenalan, ayat terdeteksi, posisi terkunci, Tentang & Lisensi. Layar baca terbuka setiap `requestListening()` (Mulai membaca, Buka ayat/juz, bookmark, terakhir dibaca, perintah suara); sebelum ada posisi ia menampilkan ikon mikrofon besar (`#reader-empty`). Tab Info punya "Catatan bacaan (untuk diagnosis)": `src/app/readingLog.ts` (murni, dites) menyimpan 400 kejadian terakhir (event mesin `verse_match`/`word_progress` beserta apakah sesi menerimanya, perubahan status sesi, dan penanda `suara mulai tingkat=N%`/`suara berhenti puncak=N%` dari `src/audio/voiceActivity.ts` untuk mengukur jeda mesin, ambang `0.004`, `DECISIONS.md` 2026-11-30 dan 2026-12-07) berisi nomor surat/ayat/kata dan waktu suara saja, tanpa audio; tombol Salin menyalin teksnya ke papan klip (dengan cadangan `execCommand`). Fokus layar baca dan "terakhir dibaca" dihitung oleh fungsi murni di `src/app/focusVerse.ts` (dites): selama sesi `expecting_next` (satu ayat sudah dibaca penuh) fokus berpindah ke ayat berikutnya (disorot, digulir ke tengah, status "Menunggu ayat berikutnya") dan "terakhir dibaca" menyimpan ayat berikutnya itu; selain itu keduanya mengikuti ayat aktif. Tombol Kembali (`#reader-back`) memanggil `leaveReader()`: menutup layar baca lalu `stopListening()`. Tombol kembali Android (dan browser) memakai History API: `src/app/readerHistory.ts` (murni, dites di `test/readerHistory.test.ts`) menambah satu entri riwayat saat layar baca dibuka; Kembali memanggil `history.back()`, dan handler `popstate` di `app.ts` yang menutup layar baca lalu `stopListening()`. Di APK, uji ponsel menunjukkan History API saja tidak cukup (tombol kembali Android mengeluarkan aplikasi ke latar belakang), sehingga `src/app/backAction.ts` (murni, dites) memutuskan aksinya lewat plugin `@capacitor/app` (dipasang hanya di workflow APK, ditemukan lewat `window.Capacitor.Plugins.App`, tidak ada di browser biasa): layar baca = keluar dari layar baca dan berhenti mendengarkan; Cari/Info = ke Beranda; Beranda = `exitApp()`. Uji ponsel pertama setelah perbaikan ini masih gagal. Dugaan penyebab: `cap sync` hanya memasang plugin yang tercatat di `package.json`, sedangkan `npm install --no-save` tidak mencatatnya. Workflow kini memasang tanpa `--no-save` (hanya di salinan CI, `--no-package-lock`), `findCapacitorApp` juga mencoba `Capacitor.registerPlugin("App")`, dan tab Info menampilkan status tombol kembali untuk diagnosis. Belum diuji di ponsel. Beranda menampilkan kartu "Terakhir dibaca" (disembunyikan bila kosong) dan daftar bookmark dengan ikon hapus.
  - Halaman persiapan model (`<div id="loading-screen">` di `index.html`, logikanya di `app.ts`): layar penuh yang menutup semuanya selama model dimuat (bar loading, status, catatan "hanya sekali"), lalu hilang saat siap. Setelah peluncuran pertama yang berhasil (`src/app/modelReadyFlag.ts`, penanda di localStorage, dites) tulisannya menjadi "Memuat model dari perangkat…" dan catatan "hanya sekali" disembunyikan; penanda tidak memengaruhi cache model sebenarnya. Saat error berganti ke keadaan gagal dengan pesan dan tombol "Coba lagi" (`beginPreparing()` lagi). Setelah 60 detik tanpa hasil muncul tombol "Tutup" sebagai pengaman unduhan macet. Menggantikan popup `<dialog>` lama.
  - Bookmark dan "terakhir dibaca" (lihat `DECISIONS.md` 2026-11-18): `src/app/bookmarks.ts` adalah modul murni (penyimpanan disuntikkan, dites di `test/bookmarks.test.ts`), `src/ui/BookmarksPanel.ts` kartu UI-nya, dan `app.ts` menyambungkannya: `currentVerse` dari snapshot `ReadingSession` memperbarui "terakhir dibaca", sedangkan membuka bookmark memakai `openPosition(reference)` di `app.ts` (`readingSession.start(reference)`, `recognition.reset()` bila sedang mendengarkan, lalu `requestListening()`), sama seperti Buka ayat, Buka juz, dan perintah `open` (`DECISIONS.md` 2026-11-18). Penyimpanan di localStorage perangkat, tanpa internet. Kartu bookmark ada di Beranda. Menyimpan bookmark dilakukan lewat ikon di tiap ayat pada layar baca (`QuranReader.setBookmarks`, logika `toggleBookmark` di `bookmarks.ts`, dites): ditekan = simpan atau hapus tanpa menghentikan bacaan, dengan pesan singkat `#reader-toast`; tombol "Simpan posisi saat ini" yang lama dihapus.
- **`src/audio/`**:
  - Bertanggung jawab penuh atas penangkapan audio perangkat keras dan resample ke format standar 16 kHz Float32.
- **`src/command/`**:
  - **`types.ts`**: Kontrak antarmuka `VoiceCommandRecognizer`, `NavigationCommand`, dan `ParseCommandResult`.
  - **`numberParser.ts`**: Parser angka kata bahasa Indonesia (e.g. *"dua ratus lima puluh lima"* -> `255`, *"lima puluh delapan"* -> `58`, *"sepuluh"* -> `10`) dan angka digit.
  - **`commandParser.ts`**: Engine pemetaan pola perintah navigasi bebas (e.g. *"Al-Baqarah ayat 255"*, *"Surat Yasin ayat 58"*, *"Al-Kahfi ayat 10"*, *"Surat 2 ayat 255"*).
    Parser juga menghasilkan command deterministik `start`, `current`, `repeat`, `next`,
    `previous`, `stop`, dan `resume`. Semua hasil command melewati handler aplikasi
    yang sama; command invalid tidak memanggil `ReadingSession`.
  - **`recognizers/`**: Implementasi recognizer yang dapat diganti (*pluggable*), seperti `WebSpeechCommandRecognizer` (meminta 3 alternatif; tebakan pertama menang bila bisa dibaca sebagai perintah, bila tidak dicoba tebakan berikutnya) dan `TextCommandRecognizer`. `WebSpeechCommandRecognizer` (2026-11-25) menjamin tombol Bicara selalu kembali: batas waktu 6 detik bila pengenal tidak pernah mulai (`START_TIMEOUT_MS`, mis. WebView), galat bila sesi berakhir tanpa hasil, dan tidak ada galat ganda atau galat setelah Berhenti manual. Di APK (`hasCapacitor(window)`) `initApp` menyembunyikan kartu `#voice-card` dan menampilkan `#voice-maintenance`; Web tidak berubah. Dijaga oleh `test/webSpeechCommandRecognizer.test.ts`.
- **`src/quran/`**:
  - **`surahData.ts`**: Data 114 surat Al-Qur'an lengkap dengan nama latin, nama arab, batas jumlah ayat yang akurat, serta kamus alias/variasi pelafalan.
  - **`validator.ts`**: Logika pencarian alias dan validasi batas ayat Al-Qur'an murni *offline* tanpa ketergantungan luar.
  - **`navigation.ts`**: Menghitung referensi ayat berikutnya, termasuk perpindahan ke awal surat berikutnya dan akhir Al-Qur'an.
  - **`content/`**: Quran Content Provider yang membaca asset teks offline independen, menyediakan surah/juz, referensi ayat, teks Arab, dan indeks kata stabil. Provider ini tidak memiliki reading state dan tidak bergantung pada Tilawa.
- **`src/recognition/` & `src/recognition/tilawa/` (Integration Boundary)**:
  - Adapter khusus yang mengimplementasikan `RecognitionAdapter` dengan membungkus Worker `@tilawa/core`.
  - Mengisolasi seluruh interaksi `@tilawa/core` dan format pesan internal worker.
  - Pemilihan engine ada di `src/recognition/createAdapter.ts`: pilihan murni di `src/recognition/engineChoice.ts` (dites): default Tilawa 1.0 (sejak 2026-11-23; dipakai di produksi Cloudflare dan APK), `VITE_TILAWA_ENGINE=v0` memakai cadangan 0.4.0 Zipformer; jalur 1.0 memakai (`recognition.v1.worker.ts` + `v1Mapper.ts`) yang menghasilkan kontrak event yang sama, sehingga `ReadingSession` dan UI tidak berubah. Lihat `TILAWA_INTEGRATION.md` bagian 6. Sumber file 1.0 (`remote` atau `local`/self-host) dipilih di worker lewat `src/recognition/tilawa/v1Assets.ts`; lihat bagian 7.
- **`src/workers/`**:
  - Menjalankan inferensi ONNX melalui public API paket Tilawa di background thread: `recognition.worker.ts` (0.4.0 Zipformer2-CTC) atau `recognition.v1.worker.ts` (Tilawa 1.0 di `main`, Tilawa 2 di cabang `tilawa-v2`; dengan cadangan model `lite`), sesuai `createAdapter.ts`.
- **`src/ui/`**:
  - Mengelola visual antarmuka, status anchor, Quran Reader, navigasi surat/juz/ayat, umpan balik validasi perintah suara, dan kontrol audio.
  - Penomoran kata (`DECISIONS.md` 2026-12-08): `toWords` di `src/quran/content/provider.ts` hanya menomori token yang punya huruf; tanda hizb dan waqaf tampil tetapi `index = -1` dan `sign: true`. Mesin Tilawa tidak menghitung tanda, jadi `QuranWord.index` harus selalu sama dengan nomor kata mesin (kursor, `matchedIndices`, tanda terlewat). Jangan menghitung nomor kata dari posisi di `words[]` karena tanda ikut ada di sana. Basmalah di depan ayat 1 (selain surat 1 dan 9) diperlakukan sama seperti tanda, dan token yang dihitung mesin sebagai dua kata (2:181, 8:6, 13:37) membawa `span: 2`.
  - `QuranReader` hanya menerima `ReadingSessionSnapshot` dan `QuranContentProvider`; posisi aktif dan progress kata selalu berasal dari snapshot, bukan state UI lokal. `word_index` Tilawa (cursor zero-based) dibandingkan langsung dengan indeks kata provider yang juga zero-based, tanpa konversi: kata di cursor berstatus `current`, kata sebelum cursor atau yang ada di `matched_indices` berstatus `passed`, sisanya `upcoming`. Jika kata terakhir ayat sudah ada di `matched_indices`, seluruh ayat berstatus `passed`.
  - Auto-follow adalah perilaku presentasi di `QuranReader`: ayat aktif di-scroll halus hanya ketika posisi ayat berubah, lalu ditangguhkan sementara setelah wheel, touch, atau navigasi keyboard manual. Resume otomatis hanya meng-scroll ulang elemen ayat yang sedang dirender dan tidak pernah mengubah `ReadingSession`.
  - `QuranNavigation` hanya meneruskan referensi tervalidasi ke callback aplikasi; target tetap dimulai melalui `ReadingSession`.
  - Font teks Arab (sejak 2026-11-26): bawaan Scheherazade New (SIL OFL; sejak 2026-11-26 sore), KFGQPC Uthmanic Script HAFS (`public/fonts/KFGQPC-UthmanicHafs-v2.2.ttf`, hak Kompleks Raja Fahd, bukan OFL; `KFGQPC-NOTICE.txt`) sebagai cadangan dan pilihan di Pengaturan. Pilihan font: modul murni `src/app/arabicFont.ts` (`createArabicFont`, kunci `quran-handsfree:arabic-font`) memasang `data-arabic-font` di `<html>`; CSS `:root[data-arabic-font="scheherazade"] .arabic-text` membalik urutan font. Sebelumnya, `styles.css` memuat `@font-face` "Scheherazade New" dari `public/fonts/ScheherazadeNew-Regular.ttf` (lisensi OFL, `OFL.txt` di folder yang sama), dipakai oleh `.arabic-text`. Berkas font ada di `APP_SHELL` `public/sw.js` agar tersedia offline, dan ikut di dalam APK lewat `dist/`. Tidak ada kode TypeScript yang berubah. Dijaga oleh `test/fontAssets.test.ts` (`DECISIONS.md` 2026-11-24 dan 2026-11-25; tinggi baris `.arabic-text` 2,2 karena tanda Scheherazade lebih tinggi).
  - Warna: semua warna di `src/ui/styles.css` ada sebagai variabel CSS di blok `:root` (49 token bernama menurut peran, mis. `--card`, `--heading`, `--primary`, `--danger`); aturan lain hanya memakai `var(--nama)`. Tampilan terang tidak berubah (CSS lama dan baru sudah dibandingkan setelah variabel dikembalikan ke nilainya). Tujuannya agar mode gelap (tahap 3) cukup menimpa blok itu. Dijaga oleh `test/themeTokens.test.ts` (tidak ada warna tertulis di luar `:root`, tidak ada variabel yang dipakai tanpa definisi atau didefinisikan tanpa dipakai). Peran dipisah bila warna sama dipakai berbeda: `--heading` (teks) dan `--primary` (latar tombol) keduanya `#0b3b32` hari ini, tetapi akan berbeda di mode gelap (`DECISIONS.md` 2026-11-25).
  - Tema (2026-11-25): modul murni `src/app/theme.ts` (`createTheme`; pilihan `terang`/`gelap`/`sistem`, bawaan `sistem`; storage disuntikkan; kunci `quran-handsfree:theme`; hanya teks persis salah satu pilihan yang diterima). `initApp` menyelesaikan pilihan menjadi `terang` atau `gelap` (`resolveTheme`, mengikuti `prefers-color-scheme` dan perubahannya), memasangnya sebagai `data-theme` di `<html>`, dan menyesuaikan `<meta name="theme-color">`. Palet gelap ada di `styles.css` sebagai `:root[data-theme="gelap"]` yang menimpa token yang sama dengan `:root`. Skrip kecil di `<head>` `index.html` memasang `data-theme` sebelum tampilan pertama agar tidak berkedip terang. Kartu Warna ada di tab Pengaturan (`[data-theme-choice]`, `#theme-hint`). Dijaga oleh `test/theme.test.ts` (termasuk menjalankan skrip di `index.html` melawan `resolveTheme`) dan `test/themeTokens.test.ts` (token palet sama, tidak ada warna di luar blok palet, kontras palet gelap minimal 4,5).
  - Ukuran huruf teks Arab: modul murni `src/app/displaySettings.ts` (`createArabicSize`; 5 tingkat, tingkat tengah = ukuran lama; storage disuntikkan seperti `modelReadyFlag.ts`; kunci `quran-handsfree:arabic-size`). `initApp` memasang skalanya ke variabel CSS `--arabic-scale` di `<html>`, dan `.arabic-text` mengalikan ukuran dasarnya dengan variabel itu. Tombol A−/A+ (`#arabic-smaller`, `#arabic-larger`), titik penanda tingkat, dan label ada di tab Pengaturan (`#view-pengaturan`, bukan lagi di bar layar baca), bersama ayat contoh Al-Fatihah 5 yang memakai kelas `.reader-ayah`/`.arabic-text` yang sama dengan layar baca. `TabView` di `viewState.ts` mendapat nilai `"pengaturan"`. Dijaga oleh `test/tabs.test.ts` (tab dan layar saling berpasangan) dan `test/displaySettings.test.ts`. Tidak menyentuh `ReadingSession`, `QuranReader`, atau adapter Tilawa. Dijaga oleh `test/displaySettings.test.ts`.

---

## 3. Batas Integrasi & Isolasi Engine

1. **Tilawa Boundary**:
   - Seluruh interaksi dengan `@tilawa/core` wajib melalui `src/recognition/tilawa/`.
   - Kode sumber upstream `../tilawa/` tidak boleh diubah.
2. **Pemisahan Jalur Suara & Perintah**:
   - Pengenalan lantunan ayat Al-Qur'an (*recitation*) dilakukan oleh model Tilawa (0.4.0 Zipformer2-CTC atau 1.0; lihat `docs/TILAWA_INTEGRATION.md` bagian 0).
   - Pengenalan perintah navigasi (*voice command*) diproses melalui layer `src/command/` dan validator `src/quran/`.
   - Perintah user langsung memulai atau memindahkan `ReadingSession`; Tilawa memperbarui `detectedVerse` serta hasil `verseMatch` melalui `ReadingSession.handleEvent()`. Anchor discovery tidak berpindah ketika hasil deteksi tidak sama persis dengan target.
3. **Desain Abstraksi Recognizer Offline**:
   - Antarmuka `VoiceCommandRecognizer` memungkinkan pergantian engine STT di masa depan (Web Speech API -> Vosk WASM -> Whisper On-Device -> Android Native SpeechRecognizer) tanpa mengubah parser atau UI.

---

## 4. Strategi Multi-Platform (Web/PWA -> Android)

- **Web/PWA (Sekarang)**: `MicrophoneCapture` (Web Audio) + `TilawaAdapter`/`TilawaV1Adapter` (Web Worker + WASM) + `WebSpeechCommandRecognizer` / `TextCommandRecognizer`.
- **Android WebView / Capacitor (Percobaan, 2026-11-19)**: kode web yang sama dibungkus menjadi APK dengan model di dalam paket (`VITE_TILAWA_V1_ASSETS=local`); lihat `docs/ANDROID_APK.md`. Adapter platform native (mis. pengenal suara Android) bisa ditambahkan lewat kontrak yang sama.
- **Android / React Native (Masa Depan)**: `NativeAudioCapture` + `NativeTilawaAdapter` + `AndroidSpeechRecognizer` dengan mengimplementasikan kontrak yang sama. Seluruh dataset `src/quran/` dan parser `src/command/commandParser.ts` portabel 100% tanpa perubahan.
