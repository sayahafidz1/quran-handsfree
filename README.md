# Quran Hands-Free

`quran-handsfree` adalah aplikasi independen untuk pengalaman membaca dan melantunkan Al-Qur'an secara hands-free (tanpa tangan).

Proyek ini merupakan **produk terpisah** dari repository `tilawa`. Engine pengenalan Al-Qur'an upstream (`yazinsai/tilawa`) digunakan murni sebagai recognition engine tanpa memodifikasi source upstream tersebut.

> **Attribution:** Quran recognition powered by Tilawa. Lihat [THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md).

## Coba Aplikasi

**https://quran-handsfree.sudirmanhafidz1.workers.dev**

- Pada pembukaan pertama di sebuah perangkat, model pengenalan diunduh dulu (sekitar 68 MB, atau 25 MB bila memori perangkat kurang). Ini hanya sekali per perangkat.
- Setelah itu bacaan dan navigasi bisa dipakai tanpa internet. Perintah suara (tombol Bicara) hanya ada di versi Web dan masih memerlukan internet; di APK kartunya diganti catatan "sedang dalam perbaikan" dan navigasi dilakukan lewat pemilih surat/ayat.
- Mikrofon hanya aktif saat aplikasi tampil di layar.

## Unduh APK Android

Dua pilihan, keduanya bertanda tangan dan modelnya sudah ada di dalam APK (tanpa unduhan model dan tanpa internet):

- **Full** (lebih tepat, sekitar 70 MB): https://github.com/sayahafidz1/quran-handsfree/releases/latest/download/quran-handsfree-full.apk
- **Lite** (lebih ringan, sekitar 27 MB, untuk ponsel dengan memori kecil): https://github.com/sayahafidz1/quran-handsfree/releases/latest/download/quran-handsfree-lite.apk

Link ini selalu mengarah ke rilis terbaru. Semua rilis ada di [halaman Releases](https://github.com/sayahafidz1/quran-handsfree/releases/latest). Android menampilkan peringatan sumber tidak dikenal karena APK dipasang di luar Play Store; itu normal. Pembaruan menimpa versi lama tanpa uninstall selama kedua APK berasal dari kunci yang sama. Detail ada di [docs/ANDROID_APK.md](docs/ANDROID_APK.md).

## Lisensi

Proyek ini dilisensikan di bawah [MIT License](LICENSE).

Pihak ketiga yang digunakan, termasuk `@tilawa/core`, memiliki atribusi dan lisensi yang dicatat dalam [docs/THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md).

---

## Struktur Proyek

```text
quran-handsfree/
├── src/
│   ├── app/                 # Bootstrapping, orkestrasi, state machine sesi, bookmark (localStorage)
│   │   └── reading/         # ReadingSession dan state machine bacaan
│   ├── audio/               # Audio capture & resampler 16 kHz Mono Float32
│   ├── quran/               # Offline Quran content, metadata, and navigation
│   ├── recognition/         # Abstraksi & kontrak pengenalan suara
│   │   └── tilawa/          # Adapter & boundary integrasi @tilawa/core
│   ├── workers/             # Web Worker untuk inferensi ONNX & Tilawa Session
│   ├── ui/                  # Presentasi & styling antarmuka
│   ├── main.ts              # Entry point utama aplikasi
│   └── vite-env.d.ts        # Type declarations lingkungan Vite
├── assets/                  # Logo asli (logo-original.png), sumber ikon 1024 px, dan ikon Android jadi (android-res/); dibuat oleh `python3 scripts/make-icons.py` (Pillow, numpy)
├── public/
│   ├── manifest.webmanifest # Konfigurasi PWA Web Manifest (termasuk ikon)
│   ├── icons/               # Ikon PWA 192/512/maskable, favicon, apple-touch-icon (dibuat oleh scripts/make-icons.py)
│   ├── sw.js                # Service worker untuk caching offline
│   ├── fonts/               # Font Qur'an Scheherazade New (bawaan sejak 2026-11-26, SIL OFL, OFL.txt) + KFGQPC Hafs (pilihan, bukan OFL; KFGQPC-NOTICE.txt); ikut di cache offline dan di APK
│   ├── quran/content.json   # Asset teks Quran offline (114 surah)
│   ├── tilawa/              # Aset runtime Tilawa 0.4.0 (npm run setup; tidak ke Git)
│   └── tilawa-v1/           # Aset self-host Tilawa (npm run setup:v1; hanya ATTRIBUTION.txt di Git)
├── capacitor.config.json    # Pengaturan APK Android (Capacitor); android/ dibuat oleh GitHub Actions
├── .claude/skills/          # Skill untuk Claude Code: antislop (6 skill, UI dan teks) dan ponytail (kode ringkas)
├── .github/workflows/       # android-apk.yml: bangun APK secara manual
├── scripts/                 # setup-tilawa.mjs (0.4.0) dan setup-tilawa-v1.mjs (1.0; di cabang tilawa-v2: Tilawa 2)
├── test/                    # Tes murni tanpa browser/model (npm test)
├── docs/
│   ├── ARCHITECTURE.md      # Detail arsitektur & pemisahan layer
│   ├── DECISIONS.md         # Catatan keputusan arsitektur (ADR)
│   ├── GOALS.md             # Tujuan produk, batasan, & backlog
│   ├── NEXT_STEPS.md        # Roadmap & langkah pengembangan berikutnya
│   ├── PROJECT_CONTEXT.md   # Konteks hidup proyek untuk kolaborasi agent/engineer
│   ├── THIRD_PARTY_NOTICES.md # Lisensi & atribusi pihak ketiga
│   └── TILAWA_INTEGRATION.md  # Spesifikasi teknis integrasi Tilawa
├── AGENTS.md                # Panduan & batasan kerja bagi agent pengembang
├── package.json             # Dependensi (@tilawa/core 0.4.0, tilawa-v1 = @tilawa/core 1.0 di main, 2.0.1 di cabang tilawa-v2, onnxruntime-web)
├── wrangler.jsonc           # Konfigurasi Cloudflare Workers (deploy otomatis dari main)
├── tsconfig.json            # Konfigurasi TypeScript
├── vite.config.ts           # Konfigurasi Vite bundler & Worker
└── README.md                # Dokumentasi utama proyek
```

`src/quran/content/` menyediakan surah, juz, ayah, teks Arab, dan indeks kata
stabil melalui `OfflineQuranContentProvider`. Provider ini tidak memiliki
reading state dan tidak mengimpor internal recognition engine. Asset
`public/quran/content.json` dicache oleh service worker untuk penggunaan
offline. Service worker (`public/sw.js`) memuat halaman dengan jaringan dulu (versi baru langsung terlihat setelah deploy) dan memakai cache hanya sebagai cadangan offline; aset berhash memakai cache dulu dan tidak pernah menyimpan jawaban HTML untuk permintaan aset. Font teks Arab (`public/fonts/ScheherazadeNew-Regular.ttf`, lisensi OFL) ikut di dalam aplikasi dan di daftar cache awal service worker (versi cache v6), sehingga harakat tampil sama di semua perangkat dan tetap ada tanpa internet. Ukuran huruf Arab bisa diubah di tab Pengaturan lewat tombol A−/A+ (5 tingkat, diingat di perangkat), dengan ayat contoh yang langsung berubah. Warna tampilan (Terang, Gelap, Ikut sistem; bawaan ikut sistem) dipilih di tab yang sama dan diingat di perangkat.

---

## APK Android (Percobaan; unduhan jadi ada di bagian "Unduh APK Android" di atas)
APK dibangun oleh GitHub Actions dari repo ini: tab **Actions**, **Build Android APK**, **Run workflow**, pilih model `lite`, `full`, atau `both`, lalu unduh APK dari Artifacts. Model ikut di dalam APK sehingga tanpa unduhan dan tanpa internet. Status: teruji di ponsel pemilik (2026-11-25); panduan dan daftar uji di [docs/ANDROID_APK.md](docs/ANDROID_APK.md).

---

## Batas Integrasi (Integration Boundary)

- **`src/recognition/tilawa/`**: Berfungsi sebagai boundary/adapter antara kontrak aplikasi dan paket publik `@tilawa/core`.
- **Pemisahan Product Logic**: Alur logika produk di masa depan (seperti `discovery -> lock -> verify -> next ayah`) **tidak boleh dicampur** ke dalam adapter Tilawa. Adapter hanya bertugas memetakan stream audio ke session Tilawa dan meneruskan event pengenalan.
- **Reading Session**: `src/app/reading/ReadingSession.ts` adalah satu-satunya konsumen event Tilawa di application layer dan mengelola state `idle`, `discovering`, `locked`, `tracking`, `expecting_next`, `mismatch`, serta `completed` dari event publik `verse_match` dan `word_progress`.
- **Navigasi Perintah**: Hasil parsing perintah teks maupun suara langsung memulai atau memindahkan target `ReadingSession`; state navigasi dan discovery tidak memiliki coordinator legacy terpisah.
- **Direct Recitation Discovery**: `verse_match` dapat memulai sesi dan mengunci ayat yang ditemukan saat belum ada pilihan manual; pilihan manual tetap menjadi target yang harus dicocokkan.
- **Isolasi Engine**: Jangan mengimpor source internal Tilawa atau menduplikasi kodenya jika API publik `@tilawa/core` mencukupi.
- **Portabilitas**: Desain arsitektur ini memungkinkan aplikasi berjalan sebagai Web/PWA saat ini dan dapat diadopsi ke React Native/Android nanti dengan mengganti adapter platform tanpa merusak product logic inti.

---

## Menjalankan Aplikasi

### 1. Instalasi Dependensi
```bash
npm install
```

### 2. Pilih Engine Pengenalan
Aplikasi memuat dua engine (tabel perbandingan: `docs/TILAWA_INTEGRATION.md` bagian 0):
- **Tilawa 1.0**: **bawaan kode** (sejak 2026-11-23) dan dipakai di versi Cloudflare serta APK. `npm run dev` biasa memakai ini. Lihat 2b.
- **Tilawa 0.4.0 (Zipformer)**: cadangan stabil, dipilih dengan `VITE_TILAWA_ENGINE=v0` dan butuh langkah 2a.

### 2a. Penyiapan Aset Runtime Tilawa 0.4.0
Jalankan setup otomatis yang mengambil aset dari Tilawa release resmi ke `public/tilawa/`:
```bash
npm run setup
```

Script setup akan memeriksa ukuran dan SHA-256, lalu mengunduh ulang aset
Zipformer yang belum ada atau tidak valid:
- `zipformer_a0w_ep1_a05.int8.onnx` dan `zipformer_a0w_ep1_a05.io.json`
- `zipformer_quran.json`
- `quran.json` (opsional untuk teks pada event Tilawa)
- `NPL-1.2.txt`

Model dipin ke Tilawa `zipformer-a0w-ep1-a0.5`, korpus fonem ke `v0.3.0`, dan
teks display ke `v0.2.0`. Untuk fresh clone, jalankan `npm run setup` setelah
`npm install`; setup dapat dijalankan ulang dengan aman. Model dan korpus
Zipformer berlisensi NPL-1.2 (non-komersial/share-alike), bukan MIT.

### 2b. Tilawa 1.0 (engine bawaan; di cabang `tilawa-v2`: Tilawa 2)
Jalankan `npm install` lalu `npm run dev`; tidak perlu variabel apa pun. Untuk memakai engine 0.4.0 sebagai gantinya, buat file `.env.local` di folder proyek (tidak ikut Git) berisi `VITE_TILAWA_ENGINE=v0` (dan jalankan langkah 2a). Secara bawaan jalur 1.0 mengunduh model dari internet (lihat `docs/TILAWA_INTEGRATION.md` bagian 6).

**Cabang `tilawa-v2` (percobaan, belum di `main`):** alias `tilawa-v1` menunjuk ke Tilawa 2 (`@tilawa/core@2.0.1`). Setelah berpindah cabang jalankan `npm install` (memperbarui `package-lock.json`) dan, untuk mode tanpa internet, `npm run setup:v1` lagi. Rincian di `docs/TILAWA_INTEGRATION.md` bagian 6 dan `docs/DECISIONS.md` 2026-12-02.

**Tanpa internet (self-host):** jalankan `npm run setup:v1` (mengunduh model 68 MB dan menyalin file WASM ke `public/tilawa-v1/`), tambahkan `VITE_TILAWA_V1_ASSETS=local` ke `.env.local`, lalu `npm run preview:local`. Detail dan batasannya di `docs/TILAWA_INTEGRATION.md` bagian 7. Atribusi CC BY 4.0: `docs/THIRD_PARTY_NOTICES.md` bagian 4.

### 3. Menjalankan Server Development
```bash
npm run dev
```

Tes murni (tanpa browser/model): `npm test`.

Untuk diagnostik pengenalan, buat `.env.local` di root proyek dengan
`VITE_DEBUG_RECOGNITION=true`, mulai ulang server, lalu buka Developer Tools >
Console dan coba perintah suara. Log `[VOICE_COMMAND]` melacak permintaan
mulai, audio/suara/bicara terdeteksi, hasil transkrip, hasil parsing, error
browser, serta penerimaan hasil oleh aplikasi. Log transkrip berisi ucapan Anda;
aktifkan hanya saat debug dan hapus/nonaktifkan flag setelah selesai. Log
`[ZIPFORMER_IO]` mencatat setiap balikan Zipformer beserta indeks chunk yang
memicunya dan hasil normalisasi. Teks `raw_transcript` dicatat lengkap;
`transcriptDelta` menunjukkan perubahan sejak balikan sebelumnya dan
`transcriptRevised` menandai koreksi. Audio tetap diproses apa adanya,
termasuk saat hening.
`[READING_SESSION]` mencatat perubahan state setelah event diterima. Log dapat
berisi teks lantunan; aktifkan hanya saat debug dan nonaktifkan flag setelah
selesai. Diagnostik hanya aktif saat development; build produksi selalu
menonaktifkannya.

### 4. Membangun untuk Produksi
```bash
npm run build
```

### 5. Deploy ke Cloudflare
Deploy berjalan otomatis: setiap push ke `main` memicu build dan deploy di Cloudflare Workers (`wrangler.jsonc`), tanpa perintah manual. Build command dan variabel `VITE_*` diatur di dashboard Cloudflare, bukan di `.env.local`. Jangan menjalankan `npm run preview` atau `npm run deploy` saat `public/tilawa-v1/` berisi model. Detail, batas 25 MiB, dan peringatannya ada di [docs/TILAWA_INTEGRATION.md](docs/TILAWA_INTEGRATION.md) bagian 6.

---

## Dokumentasi Lengkap

Untuk memahami konteks teknis dan arsitektur lebih dalam:
1. [AGENTS.md](AGENTS.md) — Panduan kerja dan batasan mutlak pengembang.
2. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Diagram arsitektur dan prinsip modularitas.
3. [docs/GOALS.md](docs/GOALS.md) — Visi produk dan fitur backlog.
4. [docs/TILAWA_INTEGRATION.md](docs/TILAWA_INTEGRATION.md) — Panduan integrasi teknis engine Tilawa.
5. [docs/PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md) — Konteks status dan panduan kelanjutan proyek.

