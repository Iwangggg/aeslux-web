# Aesluxindo

Website Central Cahaya Aesluxindo dengan katalog suku cadang, pilihan pemesanan, peta lokasi, dan panel admin.

- [Panduan singkat untuk admin](docs/PANDUAN-ADMIN.md)
- [Panduan hosting dan publikasi](docs/HOSTING.md)

## Pratinjau lokal

Gunakan Node.js 22.23.4 atau lebih baru. Dari folder proyek:

    npm ci
    npm run dev -- --background --host 127.0.0.1 --port 4322

Buka [beranda lokal](http://127.0.0.1:4322/) atau [Log In Admin](http://127.0.0.1:4322/login). Pada mode pengembangan standar, username dan kata sandi demo sama-sama `admin`. Perubahan pada folder `src` tampil di browser saat server pengembangan berjalan.

    npm run dev -- status
    npm run dev -- stop

Database lokal dibuat otomatis di `.aeslux/aeslux.sqlite` atau di direktori `AESLUX_DATA_DIR` jika ditetapkan. Menu **Setting → Impor Data Lama** tersedia jika browser masih menyimpan barang atau ulasan dari versi sebelumnya. Jalankan impor dari browser dan alamat yang pernah dipakai menyimpan data tersebut.

## Struktur proyek

| Lokasi | Isi |
| --- | --- |
| `src/pages` | Halaman toko, panel admin, dan rute API. |
| `src/components` dan `src/layouts` | Komponen dan tata letak antarmuka. |
| `src/lib` | Aturan stok, pemesanan, akun, pengaturan, dan ekspor. |
| `src/lib/database.ts` dan `src/cloudflare` | Adaptor penyimpanan Node.js dan Cloudflare. |
| `public` | Logo dan gambar publik. |
| `docs` | Petunjuk pemakaian admin dan deployment. |

Paket ZIP berisi kode proyek dan katalog contoh. Ikon marketplace berasal dari listing resmi. [Tokopedia](https://play.google.com/store/apps/details?gl=ID&hl=id&id=com.tokopedia.tkpd) · [TikTok](https://play.google.com/store/apps/details?hl=id&id=com.zhiliaoapp.musically)
