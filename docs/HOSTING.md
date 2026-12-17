# Menyiapkan Hosting Aesluxindo

## Mempertahankan alamat publik dan database sekarang

Pilihan paling sederhana adalah meningkatkan akun Cloudflare yang sekarang ke Workers Paid dan tetap memakai Worker `aeslux`. Pertahankan subdomain akun `aesluxindo`, binding `CATALOG`, dan nama objek katalog. Gunakan Worker yang sama untuk setiap pembaruan. [Dokumentasi Cloudflare Workers](https://developers.cloudflare.com/workers/platform/pricing/)

Dari `AESLUX-Web`, pasang dependensi dan buat build produksi. Jalankan deploy setelah pengecekan lokal selesai dan Wrangler sudah masuk ke akun Cloudflare pemilik situs.

```sh
npm ci
AESLUX_SITE_URL=https://aeslux.aesluxindo.workers.dev npm run build:cloudflare
npm run deploy:cloudflare
```

Catat versi aktif sebelum deploy. Cek beranda, katalog, dan halaman login sebelum dan sesudah publikasi. Dari akun admin, cek juga data barang, stok, dan pesanan. Jika revisi bermasalah, pilih versi sebelumnya melalui halaman **Deployments**. Rollback mengembalikan versi aplikasi, sedangkan penyimpanan tetap memakai data terkini. [Cara rollback di Cloudflare](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)

## Menyiapkan hosting Node.js

Gunakan layanan yang menjalankan Node.js 22.23.4 atau lebih baru, menyediakan HTTPS, dan memiliki volume penyimpanan persisten. Atur variabel ini di dashboard hosting.

| Variabel | Kapan dipakai | Isi |
| --- | --- | --- |
| `AESLUX_SITE_URL` | Saat build | Alamat HTTPS yang melayani aplikasi. |
| `AESLUX_DATA_DIR` | Saat build dan saat aplikasi berjalan | Jalur absolut ke volume yang sama, misalnya `/data/aeslux`. |
| `HOST` | Saat aplikasi berjalan | `0.0.0.0` jika platform meminta bind ke semua antarmuka. |
| `PORT` | Saat aplikasi berjalan | Port yang diberikan platform. |
| `AESLUX_ADMIN_INVITE` | Saat aplikasi berjalan | Secret kode acak untuk pendaftaran akun pertama di database baru. |
| `AESLUX_STOCK_EXPORT` | Saat aplikasi berjalan | Opsional. Isi `0` untuk menjeda fitur rekap. |

```sh
npm ci
npm run build
npm start
```

Simpan `aeslux.sqlite` di dalam volume persisten. File ini memuat barang, foto unggahan, stok, pesanan, akun, ulasan, serta pengaturan toko. Folder `sessions/` pada volume yang sama menyimpan sesi setiap browser dan perangkat secara terpisah. Jalankan satu instance Node.js untuk konfigurasi SQLite ini dan pertahankan volume saat memulai ulang. Cadangkan database dengan mekanisme backup SQLite atau snapshot volume yang konsisten. [Panduan adapter Node.js Astro](https://docs.astro.build/en/guides/integrations-guide/node/)

Jika berpindah dari Cloudflare ke penyedia lain, siapkan pemindahan data sebagai langkah terpisah. Uji salinan data di alamat sementara, cocokkan isi katalog, foto, akun, dan stok, lalu tentukan cara alamat publik akan diarahkan. ZIP sumber berisi starter katalog dan kode proyek. Data Cloudflare yang sedang dipakai berada di Durable Object milik Worker.

Untuk login Google, siapkan OAuth Client dengan callback `/auth/google/callback` di alamat HTTPS yang aktif, serta `AESLUX_GOOGLE_CLIENT_ID` dan `AESLUX_GOOGLE_CLIENT_SECRET`. Untuk instalasi baru tanpa login Google, pengelola dapat mendaftar memakai kode undangan pertama, lalu membuat akun lain dari Setting.

Gunakan nilai `AESLUX_SITE_URL` yang sama dengan domain publik HTTPS agar cookie sesi ditandai aman. Atur secret lewat dashboard hosting. Uji dua profil browser terpisah dengan akun yang sama dan pastikan keluar di satu browser tidak memutus sesi browser lain. Masa sesi dikonfigurasi 8 jam pada Node.js dan Cloudflare. [Dokumentasi sesi Astro](https://docs.astro.build/en/guides/sessions/)

Untuk APK, domain bawaan tetap memakai alamat Cloudflare. Jika domain toko berubah saat migrasi, bangun APK dengan `-PAESLUX_SITE_URL=https://domain-toko-baru` setelah HTTPS, login, dan unduhan sudah diuji di domain tersebut.

Kode undangan pertama (`AESLUX_ADMIN_INVITE`) berlaku untuk satu pendaftaran. Pada server Node.js, `AESLUX_ADMIN_PASSWORD` juga dapat dipakai untuk akun awal dengan username dari `AESLUX_ADMIN_USER` atau `admin` jika variabel username kosong. Gunakan akun terdaftar untuk pemakaian sehari-hari.

## Unduhan rekap

Admin dapat memilih **Daftar Barang → Unduh Rekap Toko**, lalu memilih PDF atau Excel. File dibuat saat diunduh dari database, mencakup stok fisik dan tersedia, pesanan, rincian barang pesanan, mutasi stok, dan ulasan. Bukti pembayaran tersimpan secara privat di database dan diunduh dari detail pesanan. Untuk menjeda ekspor, gunakan `AESLUX_STOCK_EXPORT=0` di hosting Node.js atau di bagian `vars` Cloudflare dan deploy ulang.

Pesanan lewat katalog menahan stok selama 20 menit. Tautan toko menyediakan kanal transaksi. Pesanan yang dibuat langsung di marketplace dicatat dari panel admin sampai toko menghubungkan API penjual. Data pesanan, mutasi, dan bukti bayar ikut dalam backup database penuh.
