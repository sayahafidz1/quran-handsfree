# Integrasi Engine Tilawa (Tilawa Integration)

Dokumen ini menjelaskan batas integrasi teknis antara aplikasi `quran-handsfree` dan engine pengenalan suara `@tilawa/core`.

## 0. Dua Engine: Mana yang Dipakai di Mana (status 2026-11-23)

Aplikasi memuat **dua** engine di belakang kontrak `RecognitionAdapter`. Pemilihannya saat build/dev lewat `VITE_TILAWA_ENGINE` (`src/recognition/createAdapter.ts`).

| | Tilawa 0.4.0 (Zipformer) | Tilawa (`tilawa-v1`; di cabang `tilawa-v2` isinya Tilawa 2) |
| --- | --- | --- |
| Kapan aktif | `VITE_TILAWA_ENGINE=v0` | **Bawaan kode** (tanpa variabel atau `v1`), jadi juga `npm run dev` biasa |
| Dipakai di | Hanya bila dipilih sendiri; tag cadangan `v0.4.0-stabil` (rilis Tilawa 1.0: tag `v1.0.0-stabil`) | Produksi Cloudflare, APK, dan komputer pengembang |
| Dependensi | `@tilawa/core` ^0.4.0 | `tilawa-v1` = alias `@tilawa/core@1.0.0-rc.1` di `main`; `@tilawa/core@2.0.1` di cabang `tilawa-v2` |
| Aset model | `public/tilawa/` lewat `npm run setup` (tidak masuk Git) | Diunduh saat dijalankan dari tilawa.dev (mode `remote`) atau `public/tilawa-v1/` lewat `npm run setup:v1` (mode `local`) |
| Lisensi model | NPL-1.2 (non-komersial, share-alike) | CC BY 4.0 (kredit "Tilawa (tilawa.dev)") |
| Worker | `src/workers/recognition.worker.ts` | `src/workers/recognition.v1.worker.ts` |
| Bagian dokumen ini | Bagian 1 sampai 5 | Bagian 6 sampai 7 |

Keduanya dipertahankan sengaja: 0.4.0 sebagai cadangan stabil. Sejak 2026-11-23 1.0 menjadi bawaan kode (`src/recognition/engineChoice.ts`, dites), setelah model `lite` terbukti jalan di ponsel teman; menghapus 0.4.0 belum direncanakan (lihat `DECISIONS.md` 2026-11-23).

---

## Jalur 0.4.0 (Bagian 1 sampai 5)

---

## 1. Dependensi & Atribusi (jalur 0.4.0)
- **Core Engine**: `@tilawa/core` 0.4.0 (versi dipin di `package.json`). Jalur 1.0 memakai paket alias terpisah, lihat bagian 6.
- **ONNX Web Runtime**: `onnxruntime-web` (menggunakan provider WASM SIMD single-thread).
- Vite mengecualikan `onnxruntime-web` dari dependency pre-bundling. Worker menetapkan `ort.env.wasm.wasmPaths` ke URL aset yang diimpor dengan `?url`, sehingga dev dan production memakai file WASM paket yang benar, bukan URL cache `.vite/deps`.
- Service worker tidak meng-cache modul internal Vite; saat cache berubah versi, cache lama aplikasi dihapus. Sejak perbaikan 2026-11-18 (`DECISIONS.md`) halaman dimuat jaringan-dulu, jadi versi baru terlihat setelah muat ulang biasa; hard refresh hanya diperlukan pada perangkat yang cache lamanya sudah rusak.
- **Clone Upstream**: `../tilawa/` (hanya boleh dibaca sebagai referensi upstream; tidak boleh dimodifikasi).

---

## 2. Batas Integrasi (`src/recognition/tilawa/`)

Seluruh komunikasi dengan `@tilawa/core` diisolasi di folder `src/recognition/tilawa/`:
- `TilawaAdapter.ts`: Mengelola siklus hidup Web Worker (`src/workers/recognition.worker.ts`), mengirim audio chunk 16 kHz Float32, dan menerjemahkan output worker menjadi `RecognitionEvent`.
- `types.ts`: Mendefinisikan pesan komunikasi antar-thread (`TilawaWorkerCommand`, `TilawaWorkerResponse`).
- Worker menormalisasi `WorkerOutbound` Zipformer menjadi event aplikasi: `verse_match` mempertahankan `surah`, `ayah`, `verse_text`, dan `confidence`; `word_progress` mempertahankan `surah`, `ayah`, `word_index`, `total_words`, dan `matched_indices`. Menurut source `@tilawa/core` 0.4.0, `word_index` adalah posisi cursor alignment **zero-based** di dalam ayah (selalu lebih kecil dari `total_words`), bukan jumlah kata yang selesai dan bukan penanda ayat selesai. `matched_indices` dihitung terpisah: indeks zero-based kata dengan verdict `ok` atau `unsure`, terurut, dan boleh berceruk. Field khusus engine lainnya tidak diteruskan.
- Batasan semantik `word_progress` (audit `@tilawa/core` 0.4.0): `matched_indices` dihitung ulang dari alignment terbaru pada setiap event, bukan riwayat kata yang pernah benar, sehingga kata (termasuk kata terakhir) dapat keluar-masuk daftar, terutama saat pembaca mengulang. Kata terakhir ayat tidak dijamin memperoleh verdict `ok`/`unsure`. Event hanya mewakili ayat tempat cursor berada, dan cursor dapat masuk ayat berikutnya sebelum kata terakhir ayat sebelumnya dinilai. Verdict `wrong`/`skipped`/`pending` tidak diekspos oleh `WorkerOutbound` publik. Karena itu aplikasi tidak menyimpulkan perpindahan ayat dari cursor saja; lihat keputusan 2026-11-11 di `DECISIONS.md`.
- Sesi Zipformer memakai opsi publik `stayOnSurah: true`: discovery awal tetap dapat mencari seluruh Quran, tetapi setelah terkunci engine tidak akan merelokasi tracking ke surat lain. `reset()` tetap menghapus state sesi dan memulai discovery baru dengan opsi yang sama; kontrol stop/resume aplikasi menggunakan reset ini.
- Karena `stayOnSurah: true`, engine tidak pindah surat sendiri setelah terkunci. Aplikasi memanggil `TilawaAdapter.reset()` (API publik yang juga dipakai Start/Stop) saat `ReadingSession` meminta restart discovery: ketika ayat terakhir sebuah surat selesai, dan ketika basmalah terdeteksi sebagai `verse_match` 1:1 sementara sesi menunggu ayat 1 surat lain. Perilaku engine setelah `reset()` (discovery ke seluruh Quran, apakah basmalah benar-benar dikirim sebagai 1:1, kapan event `completed` terkirim) belum diverifikasi dari source upstream maupun tes nyata; lihat `NEXT_STEPS.md`.
- Diagnostik migration berada di worker dan bootstrap aplikasi, bukan di business logic. Saat development, `VITE_DEBUG_RECOGNITION=true` menampilkan inisialisasi/status Zipformer, ayat dan confidence terdeteksi, progress kata, serta transisi/snapshot `ReadingSession`. Log tidak menyertakan teks lantunan dan tidak mencatat setiap audio chunk. Secara default log mati; production build selalu menonaktifkannya.

> **PENTING**: Alur logika produk (seperti state machine *discovery -> lock -> verify -> next ayah*) tidak boleh diletakkan di dalam adapter ini.

---

## 3. Aset Runtime Zipformer (`public/tilawa/`, hanya jalur 0.4.0)

`npm run setup` mengunduh dan memverifikasi aset runtime berikut. `@tilawa/core`
0.4.0 menetapkan `zipformer-a0w-ep1-a0.5` sebagai model default; rilis model
tersebut menyatakan korpus fonem `zipformer_quran.json` dari v0.3.0 tetap
kompatibel. Teks `quran.json` hanya dipakai untuk mengisi teks pada event
`verse_match` dan bersifat opsional bagi engine. SHA-256 lengkap dicatat bersama
prosedur setup di [`public/tilawa/README.md`](../public/tilawa/README.md).

| Berkas | Rilis sumber | Kegunaan |
| --- | --- | --- |
| `zipformer_a0w_ep1_a05.int8.onnx` | `zipformer-a0w-ep1-a0.5` | Model Zipformer2-CTC default untuk core 0.4.0 |
| `zipformer_a0w_ep1_a05.io.json` | `zipformer-a0w-ep1-a0.5` | I/O model (core 0.4.0 juga menyertakan manifest default) |
| `zipformer_quran.json` | `v0.3.0` | Korpus fonem Zipformer |
| `quran.json` | `v0.2.0` | Teks Quran opsional untuk event recognition |
| `NPL-1.2.txt` | `v0.3.0` | Lisensi model dan korpus Zipformer |

FastConformer `vocab.json`, `quran_ctc_tokens.json`, `fastconformer_full_mixed.onnx`,
dan `export_metadata.json` tidak diperlukan oleh jalur Zipformer. Jangan
mencampur korpus FastConformer dengan korpus fonem Zipformer. Model dan korpus
Zipformer tunduk pada NPL-1.2, bukan MIT; lihat
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) sebelum distribusi.

---

## 4. Kontrak Format Audio

- **Sample Rate**: Wajib `16,000 Hz` (16 kHz).
- **Channel**: Mono (`1 channel`).
- **Tipe Data**: `Float32Array` (range amplitudo -1.0 hingga +1.0).
- Resampling ditangani oleh `src/audio/MicrophoneCapture.ts`.

---

## 5. Prosedur Pembaruan (Upgrade) Engine
1. Perbarui versi `@tilawa/core` di `package.json`.
2. Pilih rilis model dan korpus yang dinyatakan kompatibel oleh upstream.
3. Perbarui sumber dan checksum pin di `scripts/setup-tilawa.mjs` serta tabel
   aset di `public/tilawa/README.md`.
4. Jalankan `npm run setup`, `npm run build`, dan uji event recognition.
5. Tinjau lisensi aset serta perbarui `docs/THIRD_PARTY_NOTICES.md` bila berubah.

---

## 6. Jalur Tilawa (alias `tilawa-v1`)

**Pembaruan 2026-12-22 (sudah di `main`)**: alias `tilawa-v1` -> `@tilawa/core@2.5.0`, model v3 (`tilawa-v3-{full,lite}-c16-l256-int8`, alamat dasar `https://tilawa.dev/v3/`, `models: "v3"` eksplisit di worker; alamat `/v2/` sudah 404). Ukuran: `full` 68.114.094 byte, `lite` 24.869.045 byte. Rincian dan alasan: `DECISIONS.md` 2026-12-22. Teks di bawah yang menyebut Tilawa 1.0, `rc.1`, atau 2.0.1 dan `/v2/` adalah riwayat, bukan keadaan `main` sekarang.

**Cabang `tilawa-v2` (2026-12-02, belum digabung ke `main`)**: alias `tilawa-v1` diarahkan ke Tilawa 2 (`@tilawa/core@2.0.1`). Nama alias, folder `public/tilawa-v1/`, worker `recognition.v1.worker.ts`, dan variabel `VITE_TILAWA_V1_*` sengaja tidak diganti supaya perubahan kecil; ganti nama baru dipertimbangkan bila v2 dipakai di `main`. Selama belum digabung, `main` memakai `rc.1` dan teks "Tilawa 1.0" di bagian ini menggambarkan `main`. Alasan dan keputusan: `DECISIONS.md` 2026-12-02.

Jalur ini sudah dipakai di **produksi Cloudflare**, tetapi masih dievaluasi (ketepatan `lite`, cadangan di ponsel lain); jalur ini bawaan kode sejak 2026-11-23 (lihat bagian 0). Untuk memakai 0.4.0, isi `VITE_TILAWA_ENGINE=v0`.

- **Dependensi**: `tilawa-v1` = alias npm, berdampingan dengan `@tilawa/core` 0.4.0. Di cabang `tilawa-v2` dipin persis ke `@tilawa/core@2.0.1` (tag upstream `v2.0.1`, 2026-12-01; tanpa `^`). Menurut panduan migrasi upstream (`docs/migration-1.0-to-2.0.md`), API sesi dan skema event (`v: 1`) tidak berubah; yang berganti hanya berkas yang dimuat (model `tilawa-v2-{full,lite}-c16-l128-int8@1`, referensi `ref-v3`, alamat dasar `https://tilawa.dev/v2/`). Opsi upstream `models: "v1"` (kembali ke model 1.0) tidak dipakai di kode kita; titik kembali kita adalah `main` (`rc.1`, tag `v1.0.0-stabil`). `package-lock.json` **belum diperbarui di cabang ini**: `npm ci` di Actions gagal sampai `npm install` dijalankan di komputer pemilik dan hasilnya dipush ke cabang. Riwayat: di `main` dipin ke `1.0.0-rc.1` (Preview, tag npm `next`) sejak 2026-11-25 (sebelumnya `rc.0`, tag upstream `v1.0.0-rc.0`, terverifikasi 2026-11-17: `npm install`, `tsc --noEmit`, dan `npm run build` lolos di komputer pemilik). Untuk rc.1: `npm view` menunjukkan versinya ada di registry npm, isi paket dibandingkan dengan rc.0 (hanya `checker`, `tracker`, `version`, CHANGELOG, `SOURCE.json`), dan ukuran serta SHA-256 model `full`/`lite` di `models-v1.json` sama dengan skrip setup. `package-lock.json` diperbarui oleh `npm install` di komputer pemilik.
- **File baru**: `src/workers/recognition.v1.worker.ts` (worker 1.0), `src/recognition/tilawa/v1Mapper.ts` (pemetaan event murni, tanpa import paket, diuji di `test/tilawaV1Mapper.test.ts`), `src/recognition/tilawa/TilawaV1Adapter.ts`, `src/recognition/createAdapter.ts` (pemilih engine). `TilawaAdapter` menerima pembuat worker opsional; worker 0.4.0 dan `ReadingSession` tidak diubah.
- **Perbedaan API 1.0**: sesi sekali pakai (`startFreeRecitation()`, `pushAudio(samples, 16000)`), event `position` (state `acquiring`/`locked`/`ambiguous`/`lost`, `observed[].word` dengan indeks kata **1-based**, `span`, `confidence`) dan `checker`. Tidak ada `stayOnSurah`, `raw_transcript`, maupun `verse_text`. Basmalah dan frasa (takbir, ruku', sujud, taslim, isti'adzah) ditangani tracker engine.
- **Pemetaan ke kontrak aplikasi** (`V1PositionMapper`): hanya event `locked` dengan kandidat teratas yang diteruskan. `verse_match` dikirim saat (surat, ayat) kandidat teratas berubah; `verse_text` disusun dari kata ayat di referensi mesin (`ref-v2` untuk 1.0, `ref-v3` untuk Tilawa 2; keduanya memecah kata sama: diperiksa 2026-12-02, 6.236 ayat dan 77.433 kata, jumlah kata per ayat sama). Event baru Tilawa 2 `position.hypotheses` (saat `ambiguous`) tidak dipakai, dan `ambiguous` tetap diabaikan. `word_progress`: `word_index = word - 1` (zero-based), `total_words` dari referensi, `matched_indices` = kata ayat itu yang tercakup `span` sampai kata terakhir yang dibaca. Event yang tidak mengubah apa pun tidak dikirim ulang. `verse_match` diberi `basmala: true` bila kandidat teratas membawa `prefix: "basmala"` (dipakai `ReadingSession` untuk membuka pencarian baru). `ambiguous`/`lost`/`acquiring` diabaikan. Event `checker` (deteksi kesalahan) belum dipakai.
- **`reset()`**: karena sesi 1.0 sekali pakai, `reset` di worker 1.0 = `dispose()` sesi lama + `startFreeRecitation()` baru + reset mapper. Model tidak dimuat ulang.
- **Aset**: model (full 68 MB / lite 25 MB, `VITE_TILAWA_V1_TIER=auto|full|lite`) diunduh dari `https://tilawa.dev/v1/` (Tilawa 2: `https://tilawa.dev/v2/`, ukuran `full` 67.805.289 byte dan `lite` 24.684.101 byte) lalu disimpan di Cache API; referensi `ref-v2.json` (4,7 MB; Tilawa 2: `ref-v3.json`, 8,5 MB, sehingga aset aplikasi dan APK bertambah sekitar 3,8 MB) dibundel dari paket. Di Tilawa 2 worker (mode `remote`) lebih dulu menghapus model 1.0 lama dari Cache API `tilawa-models` (kunci `spliced-clean@...` dan `spliced-clean-lite@...`; `isLegacyModelKey` di `v1Assets.ts`), karena SDK hanya mengganti versi lama dari id yang sama dan 68 MB itu akan tertinggal di perangkat. Penanda `lite` di `tilawa-v1-prefs` dibiarkan. File WASM onnxruntime-web dimuat dari jsDelivr sesuai versi `onnxruntime-web` terpasang (default tilawa.dev hanya menyediakan satu versi). Ini mode `remote` (bawaan): **butuh internet** dan memakai CDN pihak ketiga. Mode `local` ada di bagian 7. Provider ONNX: default Tilawa (`webgpu` lalu `wasm`), dapat dipaksa dengan `VITE_TILAWA_V1_PROVIDERS=wasm`.
- **Cadangan model ringan (mode `remote`)**: kalau memuat model gagal dengan tier `full`/`auto` (misalnya memori ponsel kurang: "failed to allocate a buffer of size 67759744"), worker otomatis mencoba tier `lite` tanpa tindakan pengguna dan menampilkan pesan status; layar error baru muncul bila `lite` juga gagal (pesan memuat kedua penyebab). Logikanya `fallbackTier()` di `v1Assets.ts` (diuji di `test/tilawaV1Assets.test.ts`). Setelah cadangan `lite` berhasil, worker menyimpan penanda "pakai lite" di Cache API (cache `tilawa-v1-prefs`, terpisah dari berkas model dan tidak disentuh service worker); peluncuran berikutnya langsung memuat `lite` lewat `chooseStartTier()`. Menghapus data situs di browser menghapus penanda itu. Mode `local` tidak punya cadangan karena `setup:v1` hanya mengunduh model `full`. Ketepatan `lite` belum diukur; pengguna di ponsel lemah bisa mendapat ketepatan lebih rendah.
- **Lisensi**: bobot model 1.0 berlisensi CC BY 4.0 (menurut model card upstream), bukan NPL-1.2; lihat `THIRD_PARTY_NOTICES.md`.
- **Deploy Cloudflare (mode `remote`)**: Cloudflare Workers menolak aset di atas 25 MiB, sedangkan `onnxruntime-web/all` membuat Vite menaruh `ort-wasm-simd-threaded.jsep-*.wasm` (26,5 MiB) di `dist/assets/`. Karena mode `remote` memuat WASM dari jsDelivr, file itu dibuang lewat Build command di dashboard Cloudflare: `npm run build && rm -f dist/assets/ort-wasm-simd-threaded.jsep-*.wasm`. Variabel build diisi di dashboard (bukan `.env.local`, yang tidak ada di Git): `VITE_TILAWA_ENGINE=v1`, `VITE_TILAWA_V1_TIER=full`, `VITE_TILAWA_V1_PROVIDERS=wasm`; `VITE_TILAWA_V1_ASSETS` dibiarkan kosong dan jangan diisi `local` di sana. Deploy sukses pada 2026-11-17 (alamat `https://quran-handsfree.sudirmanhafidz1.workers.dev`). Konfigurasi ini hanya ada di dashboard; lihat `DECISIONS.md` 2026-11-17. Deploy berjalan otomatis: setiap push ke `main` memicu build dan deploy, build yang gagal tidak menimpa situs yang sedang hidup, dan build untuk branch lain gagal tanpa dampak (opsi "Enable Preview builds" boleh dimatikan). Model tidak ikut di situs: pada pembukaan pertama di sebuah perangkat model diunduh dulu (sekitar 68 MB `full` atau 25 MB `lite`, dengan popup pemuatan), lalu diambil dari cache perangkat, termasuk saat tanpa internet. **Jangan menjalankan `npm run preview` atau `npm run deploy` (Wrangler) saat `public/tilawa-v1/` berisi model hasil `npm run setup:v1`**: berkas model 68 MB melewati batas 25 MiB. Uji tanpa internet di komputer memakai `npm run preview:local`.
- **Sudah terverifikasi** (2026-11-17, di komputer pemilik proyek): kompilasi TypeScript (`tsc --noEmit`) dan build Vite lolos, dan build Cloudflare berhasil.
- **Belum diverifikasi**: tes nyata di ponsel (unduhan model, mikrofon, bacaan) pada alamat Cloudflare, perilaku WebGPU/WASM di dalam worker, kecocokan segmentasi kata `ref-v2` dengan indeks kata `public/quran/content.json` (sorotan kata bisa bergeser), serta pemetaan "ayat selesai" dari `span`. Semuanya harus dicek lewat tes nyata.
- **Tilawa 2, belum diverifikasi** (cabang `tilawa-v2`): `npm install` dan `package-lock.json`; `tsc --noEmit` dan build (tipe `ReferenceAssetV3` di worker); unduhan model v2 dan SHA-256 (angka di skrip dicocokkan dengan `models-v2.json` upstream dan model card, bukan dari paket terpasang); kecocokan versi `onnxruntime-web` terpasang (`^1.24.2`) dengan v2 (peer upstream `>=1.19.0`, dikembangkan dengan 1.30.0); kecepatan dan memori di ponsel pemilik (angka kecepatan dan error fonem v2 belum dipublikasikan upstream); serta apakah kursor mundur dan sorotan telat berkurang. Klaim upstream (uji mereka sendiri, bukan kita): peringatan palsu dari 84 pengguna baru 1 berbanding 49 di 1.0, dan rekaman juz 1 sampai 13: `lite` 21, `full` 26 sampai 28 berbanding 128 dan 88. Klaim itu soal pemeriksa kesalahan, bukan pelacak posisi. Rencana uji banding di `NEXT_STEPS.md`.

---

### Catatan: R2 (belum dikerjakan, hanya evaluasi 2026-11-18)
Menaruh model di Cloudflare R2 **tidak menghilangkan unduhan pertama** di tiap perangkat; yang menghilangkan unduhan ulang adalah cache browser, yang sudah dipakai (Cache API). R2 hanya memindahkan sumber unduhan dari `tilawa.dev` ke bucket milik sendiri: aplikasi tidak bergantung pada server pihak lain, dan tanpa biaya egress. Syaratnya: bucket publik lewat domain sendiri (bukan `r2.dev`, yang dibatasi untuk uji), aturan CORS, perubahan kecil di `v1Assets.ts` (alamat dasar model dari variabel build), dan atribusi CC BY 4.0 tetap dipenuhi. Akun R2 bisa meminta metode pembayaran walau ada kuota gratis (periksa di dashboard). Untuk benar-benar "seperti lokal" tanpa unduhan sama sekali, jalurnya adalah APK dengan model di dalam paket (mode `local`).

## 7. Self-host Tilawa (mode `local`, tanpa internet)

Tujuan akhir aplikasi adalah APK yang berjalan tanpa internet, jadi semua file Tilawa harus berasal dari aplikasi sendiri. Mode ini dipilih dengan `VITE_TILAWA_V1_ASSETS=local` (bersama `VITE_TILAWA_ENGINE=v1`); tanpa itu mode `remote` (bagian 6) tetap bawaan.

- **Siapkan file**: `npm install` lalu `npm run setup:v1` mengisi `public/tilawa-v1/` (tidak ikut Git, kecuali `ATTRIBUTION.txt`) dengan layout yang sama seperti `https://tilawa.dev/v2/` (di `main`/1.0: `/v1/`): `models/tilawa-v2-full-c16-l128-int8/1/model.onnx` (full, 67.805.289 byte; di `main`: `models/spliced-clean/1-int8/model.onnx`, 67.759.744 byte), file `ort-wasm-simd-threaded*` dari `node_modules/onnxruntime-web/dist/` ke `runtime/ort/<versi>/` (versi yang sama dengan yang terpasang, sehingga cocok dengan jalur bawaan SDK), serta `NOTICE.md` dan `LICENSE.txt` dari paket `tilawa-v1`. `-- --tier=lite` atau `-- --tier=both` memilih model lite (`models/tilawa-v2-lite-c16-l128-int8/1/model.onnx`, 24.684.101 byte; di `main`: 24.650.054 byte). Ukuran dan SHA-256 model dipin di `scripts/setup-tilawa-v1.mjs`, diambil dari registri paket (`models-v2.json` di 2.0.1; `MODEL_REGISTRY` di 1.0.0-rc.1); file yang tidak cocok dibuang. `test/tilawaV2Pin.test.ts` menjaga agar alias, alamat `/v2/`, jalur model, dan `ref-v3` tidak tanpa sengaja kembali ke 1.0.
- **Di worker**: `createTilawa({ assetBase: <origin><BASE_URL>tilawa-v1/, reference, tier, providers, storage })`. Model, WASM, dan referensi tidak diminta ke situs lain. `tier` di mode lokal bawaannya `full` (bukan `auto`, agar SDK tidak memilih model yang tidak diunduh); ubah dengan `VITE_TILAWA_V1_TIER=lite`. `storage` adalah penyimpanan di memori (`createMemoryStorage`): model tidak ditulis ke Cache API, sehingga jendela incognito berperilaku sama dengan biasa dan tidak bergantung pada cache; konsekuensinya model dibaca dari server aplikasi setiap sesi dimuat. Logika pemilihan mode/tier/alamat ada di `src/recognition/tilawa/v1Assets.ts` (murni, diuji di `test/tilawaV1Assets.test.ts`).
- **Service worker**: `public/sw.js` tidak men-cache apa pun di `/tilawa-v1/` (versi cache menjadi `v3`), agar model 68 MB tidak tersimpan dua kali.
- **Pratinjau lokal**: gunakan `npm run preview:local` (`vite preview`). `npm run preview` dan `npm run deploy` memakai Wrangler yang membatasi sekitar 25 MiB per aset, sehingga **jangan menjalankannya selama `public/tilawa-v1/` berisi model**. Deploy Cloudflare tetap memakai mode `remote`.
- **Pemeriksaan SDK**: saat memuat, SDK memeriksa ukuran dan SHA-256 model terhadap registry bawaannya. Pada halaman `http` biasa tanpa WebCrypto (bukan `localhost`/`https`), SHA-256 dilewati dan hanya ukuran yang diperiksa.
- **Atribusi**: lihat `THIRD_PARTY_NOTICES.md` bagian 4; ditampilkan di layar "Tentang & Lisensi" dan `public/tilawa-v1/ATTRIBUTION.txt`.
- **Belum diverifikasi** (tidak ada `npm install`, `tsc`, build, atau unduhan dari `tilawa.dev` di lingkungan pembuatan): skrip `setup:v1` belum pernah dijalankan (checksum disalin dari registry paket, bukan dihitung dari file); nama file `ort-wasm-simd-threaded*` yang benar-benar dibutuhkan jalur WebGPU/WASM; pemuatan modul `.mjs` ONNX Runtime dari `public/` oleh dev server Vite; serta perilaku di WebView APK. Uji: `npm run setup:v1`, `npm run build`, `npm run preview:local`, putus internet, buka jendela incognito, dan pastikan tab Network tidak memuat apa pun dari domain lain.

## Catatan Status Uji Ponsel (2026-11-18)
Teruji aman di ponsel pemilik pada jalur 1.0 mode `remote` (Cloudflare): popup pemuatan, mode pesawat setelah cache terisi, Al-Ikhlas ke Al-Falaq dengan/tanpa basmalah, ayat kembar 2:214, jeda 10 detik, isti'adzah, membaca sambil berjalan, layar menyala, Berhenti lalu Mulai membuka pencarian baru. Belum ada bukti: cadangan `lite` di ponsel yang gagal memuat `full`, ketepatan `lite`, dan log run 29:4. Mikrofon tidak menyala di luar aplikasi (prinsip produk, `DECISIONS.md`).
