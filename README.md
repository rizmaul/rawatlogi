# Rawatlogi (dan aplikasi lain)

Repositori ini menjalankan beberapa aplikasi terpisah di satu situs. Pilih aplikasi di `/` atau lewat pengalih aplikasi (app switcher). Setiap aplikasi punya halaman, API, database D1, bucket R2, endpoint MCP, dan token sendiri. Lihat [docs/multi-app.md](docs/multi-app.md).

- **Rawatlogi** (`/rawatlogi`): studio konten affiliate berbasis bukti untuk X dan Threads, dengan katalog produk, foto, riset ilmiah, draf, dan kalender posting manual.
- **Copy Their Style** (`/copytheirstyle`): studio afiliasi fashion. Simpan produk dari TikTok Shop, Shopee, Tokopedia dan marketplace lain, uraikan look yang ingin ditiru per item, lalu tulis post untuk X, Threads, Facebook, Pinterest dan TikTok. Detail: [docs/multi-app.md](docs/multi-app.md).

## Memulai

Proyek aktif: `C:/Users/rizki.m_mekari/Documents/Personal/affiliate-evidence-studio`.

```powershell
npm install
npm run setup
npm run dev
```

Gunakan Node 24. Pemilih aplikasi: http://127.0.0.1:5173 (Rawatlogi di `/rawatlogi`, Copy Their Style di `/copytheirstyle`). API: http://127.0.0.1:8787/api/rawatlogi dan `/api/copytheirstyle`. Kedua aplikasi tidak punya AI penulis bawaan: LLM pilihanmu bekerja lewat MCP. Satu pengecualian: Copy Their Style membuat gambar look dengan Gemini bila `GEMINI_API_KEY` diisi di `.dev.vars` (lihat [docs/multi-app.md](docs/multi-app.md)). Setup menerapkan migrasi lokal tanpa menghapus data produk, serta membuat kunci enkripsi dan token MCP tiap aplikasi di `.dev.vars` yang diabaikan Git.

## Alur riset dan penulisan

1. Tambahkan produk dan tautan affiliate. Foto JPEG, PNG, atau WebP hingga 5 MB dapat diunggah melalui formulir produk.
2. Di Research library atau Writing studio, pilih **New research session** atau **New writing session**.
3. Pilih produk dari galeri bergambar dengan pencarian dan paginasi, delapan produk per halaman.
4. Isi arahan opsional untuk AI, lalu buat saran pertanyaan/topik. Topik juga bisa ditulis dan diedit sendiri.
5. Mulai sesi: setiap topik memiliki pekerjaan, progres, hasil, dan status tersendiri. Maksimal sepuluh topik per batch.
6. Tinjau sumber dan klaim. Hasil riset tidak otomatis menjadi klaim yang disetujui.
7. Tinjau draf X dan Threads, jadwalkan di kalender WIB, lalu posting secara manual.

Produk tetap menjadi pusat hubungan antara informasi produk, sumber ilmiah, sesi, klaim, draf, jadwal, dan tautan hasil publikasi.

## API

Workspace settings mengatur base URL, model, effort, protokol, format JSON, batas token, dan API key. Key disimpan terenkripsi di backend, tidak dikembalikan ke browser. **Save & test connection** menguji konfigurasi melalui worker yang juga menjalankan generasi.

Instalasi ini memakai gateway `https://rkapi.com/v1`, model `deepseek-v4.1-flash`, dan effort `max`. Endpoint Responses gateway mengalami error upstream saat diuji; endpoint Chat Completions berhasil dengan model dan effort yang sama, sehingga protokol instalasi ini dipilih secara eksplisit sebagai Chat Completions. Protokol tetap bisa diubah di Settings. Tidak ada fallback model atau penurunan effort otomatis.

Generasi tidak lagi memakai Codex CLI atau login ChatGPT. Konfigurasi Codex global pengguna tidak diubah.

## Dokumentasi

- [Multiple apps: isolation, switching, adding an app](docs/multi-app.md)
- [Cloudflare deployment and Git setup](docs/cloudflare-deployment.md)
- [Panduan lengkap API dan sesi](docs/api-sessions.md)
- [Alur riset dan penulisan](docs/workflow.md)
- [Arsitektur dan data](docs/architecture.md)
- [Setup dan operasi](docs/operations.md)
- [MCP server: kontrol oleh Claude / AI lain](docs/mcp.md)
- [Brand Rawatlogi: design system, playbook media sosial, kanvas Claude Design](brand/README.md)

## Scraper katalog fashion

`npm run scrape` mengambil nama, harga, warna, link, dan URL gambar produk dari situs Indonesia Zara, Pull&Bear, Bershka, Stradivarius, Massimo Dutti, Erigo, Cottonink, This Is April, Buttonscarves, dan Thenblank. Hasilnya ditulis ke `data/catalog/<brand>.json` dan `data/catalog/all.json` (folder `data/` tidak masuk git).

```powershell
npm run scrape -- zara erigo --per-type 5 --images
```

Produk diambil merata per jenis pakaian (t-shirt, kemeja, atasan, knitwear, jaket, jeans, celana, rok, dress, sepatu, tas, aksesori, dan lainnya) dan per gender untuk toko yang punya menu wanita dan pria. Menu tiap toko dicocokkan ke jenis pakaian berdasarkan nama; halaman sale hanya dipakai untuk jenis yang tidak ada di menu utama. Di akhir, scraper menampilkan jenis yang ada dan yang tidak ada per brand, dan menyimpannya di `data/catalog/coverage.json`.

- `--per-type N`: jumlah produk per jenis pakaian per gender (default 10).
- `--limit N`: batas total per brand (default tanpa batas).
- `--images`: unduh gambar ke `data/catalog/images/<brand>/` (`--images-per-product N`, default 1).
- `--delay ms`: jeda antar-request (default 1500).
- `--no-details`: lewati halaman produk Zara (satu request per produk) yang berisi deskripsinya.

Setiap produk juga menyimpan apa yang ditulis toko tentangnya: `description`, `material`, `care`, `sizes`, `family` (kelompok produk versi toko), dan `fit` jika toko menyebutnya (oversized, slim, wide-leg, dan sebagainya). Yang tidak ada dibiarkan kosong, tidak ditebak.

### Tag gaya (AI)

`npm run catalog:tag` memberi setiap produk tag gaya tetap: `role`, `colorFamily`, `primaryColor`, `pattern`, `formality` (1–5), `aesthetics` (dari daftar aesthetic Copy Their Style), `silhouette`, `season`, `occasions`, `feel` (satu kalimat), dan `confidence`. Tag dibaca oleh Gemini (gemini-3.5-flash-lite) dari foto pertama produk ditambah teks toko. Ini output AI, bukan fakta brand: disimpan terpisah di `data/catalog/tags.json` dengan model, versi prompt, dan tanggal. Fit dari toko selalu menang atas tebakan model, dan produk yang perannya tidak cocok dengan jenis pakaian dari scraper, atau yang confidence-nya rendah, diberi `flags` untuk dicek.

```powershell
npm run catalog:tag -- --dry-run
```

`--dry-run` hanya menghitung produk yang akan di-tag, tanpa memanggil API; `--limit N`, `--concurrency N` (default 2), `--model id`, dan `--force` (tag ulang) juga tersedia. Menjalankan ulang hanya men-tag produk baru atau yang fotonya berubah. Kunci: `GEMINI_API_KEY` dari environment, atau dari `.dev.vars` (kunci yang sama dengan Copy Their Style); kunci tidak pernah dicetak.

Di Copy Their Style, tag ini disimpan di field `styleTags` setiap produk (bukan di catatan). Halaman Products punya filter role, aesthetic, occasion, warna, season, formality, dan "Tags to check"; halaman produk menampilkan bagian Style tags. Lewat MCP, `list_products` menerima filter yang sama, sehingga AI bisa mencari potongan untuk outfit. Tag yang diubah tangan (`source: "user"`) tidak ditimpa saat impor ulang. Mengubah tag tidak mengembalikan post yang sudah di-approve ke draft.

Untuk melihat hasilnya, jalankan `npm run catalog` lalu buka http://127.0.0.1:5180. Halaman ini membaca semua file `data/catalog/<brand>.json` (tombol Refresh memuat ulang tanpa restart), dengan pencarian, filter brand/jenis pakaian/gender/kategori toko/harga/diskon, urutan, galeri foto, link ke toko, dan tombol salin caption.

Scraper mematuhi `robots.txt`, memberi jeda antar-request, dan berhenti jika situs menolak akses (403). Uniqlo tidak disertakan karena menolak request non-browser. Foto produk adalah milik brand: gunakan sebagai referensi, bukan untuk di-repost apa adanya. Satu item dengan beberapa warna digabung menjadi satu produk.

### Masuk ke Copy Their Style

`npm run catalog:import` memasukkan hasil scrape ke Copy Their Style lewat endpoint MCP-nya (validasi yang sama dengan input manual). `npm run catalog:sync` menjalankan scrape lalu import sekaligus. Keduanya memakai server lokal (`npm run dev`) kecuali diberi `--target prod`.

```powershell
npm run catalog:sync -- zara erigo --per-type 5 --photos 2
```

- Brand dicocokkan berdasarkan nama dan dibuat jika belum ada (asal lokal/internasional dan website diisi).
- Produk dicocokkan berdasarkan link halaman toko (`listingUrl`). Import ulang memperbarui nama, harga, warna, kategori, dan catatan, tanpa membuat duplikat, dan tidak menghapus catatanmu sendiri.
- Jenis pakaian dipetakan ke kategori Copy Their Style (Tops, Bottoms, Dresses, Outerwear, Shoes, Bags, Accessories, Other). Gender, kategori toko, dan harga sebelum diskon masuk ke catatan.
- Copy Their Style mewajibkan affiliate link. Selama belum ada, link halaman toko dipakai sebagai `affiliateUrl` dan catatan produk menyebutkannya: ganti dengan affiliate link sebelum memakai produk di posting berbayar. Produk masuk sebagai belum dikonfirmasi ("To Check").
- `--photos N`: jumlah foto per produk baru (default 1, foto pertama jadi thumbnail). `--dry-run`: tampilkan rencana tanpa mengubah apa pun.
- Token dibaca dari `.dev.vars` (`MCP_TOKEN`, atau `PROD_MCP_TOKEN` untuk `--target prod`) dan tidak pernah dicetak.

## Verifikasi dan batasan

`npm run build` memeriksa sintaks worker, TypeScript, dan build UI. `npm test` mencakup kontrak provider, enkripsi settings, sesi dengan D1 terisolasi, penyimpanan gambar, routing, paginasi, dan aturan tinjauan klaim.

Semua aksi Rawatlogi tersedia sebagai MCP tools di `/mcp/rawatlogi` (bearer token `MCP_TOKEN` di `.dev.vars`; Copy Their Style memakai `/mcp/copytheirstyle` dengan token yang sama), lihat [docs/mcp.md](docs/mcp.md). Pada `--env production`, dashboard dan API bersifat publik tanpa login; `/mcp` tetap memerlukan bearer token. Link localhost tidak dapat dibagikan ke komputer lain. Worker harus berjalan agar antrean diproses. Riset mengambil publikasi nyata dari Europe PMC/PubMed; fallback PubMed dapat hanya menyediakan metadata, yang ditandai jelas. Tidak ada scraping Shopee atau posting otomatis. Pembuatan gambar AI hanya ada di Copy Their Style (gambar look via Gemini).

Ekspor JSON versi 2 mencakup record, jobs, dan sesi; tidak mencakup key, pengaturan API, atau berkas gambar. Simpan state Wrangler dan `.dev.vars` untuk backup lengkap. UI restore belum tersedia.

Draft voice and real-X-post research: [writing voice research](docs/writing-voice-research.md). New writing jobs use a conversational writer plus a separate evidence-aware editor; this adds one generation call per job.
