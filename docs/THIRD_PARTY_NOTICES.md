# Pemberitahuan Pihak Ketiga (Third-Party Notices)

Dokumen ini mencatat lisensi, atribusi, dan hak cipta dari perangkat lunak serta komponen pihak ketiga yang digunakan dalam proyek `quran-handsfree`.

---

## 1. Tilawa

**Attribution:**
> Quran recognition powered by Tilawa.

Tilawa dikembangkan oleh **yazinsai** dan digunakan sebagai upstream recognition engine melalui paket `@tilawa/core`. Kode sumber Tilawa dilisensikan di bawah **MIT License**.

```text
MIT License

Copyright (c) 2026 yazinsai

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 2. Model dan Korpus Fonem Zipformer

`public/tilawa/zipformer_a0w_ep1_a05.int8.onnx` dan
`public/tilawa/zipformer_quran.json` berasal dari rilis resmi Tilawa dan
merupakan derivative dari pekerjaan Quran-Lab. Keduanya dilisensikan di bawah
**Quran-Lab No-Profit License 1.2 (NPL-1.2)**, bukan MIT. Lisensi tersebut
melarang penggunaan komersial dan mensyaratkan distribusi share-alike. File
lisensi resmi `NPL-1.2.txt` disediakan oleh script setup bersama aset.

I/O manifest model (`zipformer_a0w_ep1_a05.io.json`) berasal dari rilis model
yang sama. `quran.json` adalah data teks display opsional dari rilis Tilawa
v0.2.0; aset UI utama tetap `public/quran/content.json`. Pertahankan atribusi
upstream dan verifikasi ketentuan lisensi sebelum mendistribusikan aplikasi.
Versi sumber, ukuran, dan SHA-256 aset tercatat di
[`public/tilawa/README.md`](../public/tilawa/README.md).

---

## 3. ONNX Runtime Web

- `onnxruntime-web` digunakan untuk menjalankan inferensi model ONNX di sisi klien/browser.
- Dilisensikan di bawah **MIT License** oleh Microsoft Corporation.

---

## 4. Tilawa (1.0 di `main`; Tilawa 2 di cabang `tilawa-v2`)

- **Kode**: `@tilawa/core` (MIT) dipasang sebagai alias `tilawa-v1`: 1.0.0-rc.1 di `main`, 2.0.1 di cabang `tilawa-v2`.
- **Model**: bobot `spliced-clean` (full) dan `spliced-clean-lite` berlisensi **CC BY 4.0** (model card upstream: "Credit 'Tilawa (tilawa.dev)' and the sources above when you redistribute them"). Berbeda dari NPL-1.2 untuk Zipformer 0.4.0. Model dipakai **tanpa perubahan**. Tautan lisensi: https://creativecommons.org/licenses/by/4.0/
- **Model Tilawa 2 (cabang `tilawa-v2`)**: `tilawa-v2-full-c16-l128-int8` dan `tilawa-v2-lite-c16-l128-int8`, juga **CC BY 4.0** (model card upstream 2.0.1), dipakai tanpa perubahan. Sumber latih menurut `NOTICE.md` upstream pada tag `v2.0.1` (dibaca dari repo upstream, belum dari paket terpasang): tlog (`tarteel-ai/tlog`, Tarteel, CC-BY-4.0); MIT: `Salama1429/tarteel-ai-everyayah-Quran`, `azizbekphd/ikhlas_recitations`, `obadx/muaalem-annotated-v3`, `obadx/qdat`, `sobolev210/quran-recitation-errors`; CC0-1.0: `fawazahmed0/quran-audio`; Apache-2.0: `rabah2026/Quran-Ayah-Corpus`, `zaibihassan/Quranic-Recitation-Data`; rekaman kontributor tilawa.dev (tidak disebarkan). Referensi `ref-v3` disusun dari teks Tanzil dengan quran-transcript (MIT). Quranic Universal Ayahs dan muaalem tidak disebut sebagai sumber model v2 (berbeda dari 1.0), sehingga teks di layar Tentang & Lisensi dan `public/tilawa-v1/ATTRIBUTION.txt` di cabang ini tidak lagi memuatnya. Teks ini perlu ditinjau pemilik sebelum rilis publik.
- **Sumber yang atribusinya ikut berlaku** (menurut `NOTICE.md` upstream): tlog (`tarteel-ai/tlog`, Tarteel, CC-BY), Quranic Universal Ayahs (QUD Technologies, CC-BY), muaalem (MIT), quran-transcript (MIT), k2-fsa icefall (Apache-2.0), ONNX Runtime (MIT), dan Tanzil (teks Uthmani rujukan; Tanzil meminta teks direproduksi apa adanya, dikreditkan ke Tanzil, dengan tautan ke https://tanzil.net).
- **Di mana atribusi ditampilkan**: layar "Tentang & Lisensi" di aplikasi (`index.html`), `public/tilawa-v1/ATTRIBUTION.txt` (ikut terkemas bersama build), serta `NOTICE.md` dan `LICENSE.txt` paket yang disalin `npm run setup:v1` ke `public/tilawa-v1/`. Untuk APK, pastikan layar Tentang & Lisensi tetap ada dan berkas-berkas itu ikut di dalam paket.
- **Sumber file saat berjalan**: mode `remote` (bawaan) memuat model dari `tilawa.dev` dan WASM dari jsDelivr; mode `local` memuat semuanya dari aplikasi sendiri (lihat `TILAWA_INTEGRATION.md` bagian 6).
- Verifikasi teks `NOTICE.md` paket setelah `npm install` sebelum distribusi publik; ringkasan di atas disusun dari salinan upstream yang dibaca, bukan dari paket yang terpasang.

---

## 5. Font Scheherazade New (Teks Arab)

- **Berkas**: `public/fonts/ScheherazadeNew-Regular.ttf` (Scheherazade New Regular versi 4.500, sekitar 324 KB; SHA-256 `794bac8dc9e83d1d620bc471ea694f5f31d0965ce8006490a79dfc51a2d283b3`), sumber: https://software.sil.org/scheherazade/.
- **Lisensi**: SIL Open Font License 1.1, hak cipta 1994-2026 SIL Global, Reserved Font Names "Scheherazade" dan "SIL". Teks lisensi lengkap ada di `public/fonts/OFL.txt` dan harus selalu ikut bersama berkas font (syarat OFL butir 2). Font dipakai **tanpa perubahan** dan tidak dijual terpisah.
- **Fungsi**: dimuat lewat `@font-face` di `src/ui/styles.css` untuk teks Arab di layar baca, agar harakat tampil sama di semua perangkat, juga tanpa internet (ikut di cache service worker dan di dalam APK).
- **Di mana atribusi ditampilkan**: layar "Tentang & Lisensi" di aplikasi (`index.html`) dan dokumen ini.
- Cakupan karakter diperiksa 2026-11-24: seluruh 69 kode karakter Arab (di luar spasi) yang dipakai `public/quran/content.json` ada di font ini. Font sebelumnya (Amiri) sudah diganti karena menumpuk tanda di beberapa kata (`DECISIONS.md` 2026-11-25).

## 6. Font KFGQPC Uthmanic Script HAFS (Teks Arab, bawaan sejak 2026-11-26)

- **Berkas**: `public/fonts/KFGQPC-UthmanicHafs-v2.2.ttf` (versi 2.2, sekitar 298 KB; SHA-256 `a6e59510dcaf3ec99db49427321a035ed94af555ffc7d27e7f430b5fd5e179f8`), disalin tanpa perubahan dari salinan di https://github.com/mustafa0x/qpc-fonts. Sumber resmi: https://fonts.qurancomplex.gov.sa (disarankan pemilik membandingkan hash dengan unduhan resmi).
- **Pemilik hak**: King Fahd Glorious Quran Printing Complex (Madinah). **Ini bukan OFL.** Syarat yang dinyatakan di halaman font Kompleks: hak penuh atas font dan komponennya ada pada Kompleks; pihak lain tidak boleh memprogram ulang, mengubah, atau menjualnya demi bayaran. Berkas font tidak diubah dan tidak dijual lepas; ringkasan ini ikut bersama font di `public/fonts/KFGQPC-NOTICE.txt`.
- **Belum terverifikasi**: teks lengkap syarat penyematan di aplikasi (halaman hak cipta Kompleks, http://dm.qurancomplex.gov.sa/copyright-2/) tidak bisa dibaca saat pekerjaan ini dibuat. Aplikasi ini tidak dijual dan gratis. **Baca syarat itu atau tanya Kompleks sebelum aplikasi dimonetisasi.** Cadangan: Scheherazade New (OFL, bagian 5) tetap terpasang dan bisa dipilih di Pengaturan, jadi mengganti bawaan cukup mengubah satu baris CSS dan satu konstanta.
- **Fungsi**: bawaan untuk teks Arab lewat `@font-face` di `src/ui/styles.css`; pilihan font di tab Pengaturan (`src/app/arabicFont.ts`). Ikut di cache service worker dan di dalam APK.
- **Di mana atribusi ditampilkan**: layar "Tentang & Lisensi" di aplikasi (`index.html`) dan dokumen ini.
- Cakupan karakter diperiksa 2026-11-26: dari 70 karakter berbeda di `public/quran/content.json`, hanya U+FEFF (karakter tak terlihat, satu kali) yang tidak ada di font; semua huruf dan tanda Arab ada.


---

## 7. Logo aplikasi

- **Berkas**: `assets/logo-original.png` (asli, tidak diubah) dan ikon turunannya di `assets/` dan `public/icons/` (dibuat oleh `scripts/make-icons.py`; hanya pemotongan, penempatan di tengah, dan penggantian pita bawah dengan warna latar).
- **Sumber**: logo disediakan oleh pemilik proyek. Asal-usul gambar dan hak pakainya menjadi tanggung jawab pemilik; dokumen ini tidak mencatat pihak ketiga. Bila gambar dibuat dengan alat AI atau diambil dari sumber lain, pemilik perlu memeriksa ketentuan alat atau sumber itu sebelum rilis publik.
- **Isi**: gambar tidak memuat tulisan, huruf Arab, atau ayat.

---

## 8. Skill agent di `.claude/skills/`

Berkas panduan untuk Claude Code. Tidak ikut ke dalam aplikasi web maupun APK. Disalin pada 2026-12-22 dari repository `umkm-saas` (commit `56dfebf`).

- **antislop** 4.1.1 (6 skill): https://github.com/miqdadbadjuber/anti-slop. Salinan ini tidak menyertakan berkas lisensi untuk antislop sendiri.
- **Referensi di `antislop-ui` dan `antislop-human`**: diadaptasi dari `web-quality-skills` karya Addy Osmani, lisensi MIT. Teks lisensi ada di `LICENSE-web-quality-skills` pada kedua folder.
- **ponytail**: tertulis MIT di `SKILL.md`; salinan ini tidak menyertakan teks lisensinya. Paragraf batas di awal berkas diubah untuk repository ini.
