# Aesluxindo

Website Central Cahaya Aesluxindo (`https://aesluxindo.my.id`) dengan katalog suku cadang, pilihan pemesanan, peta lokasi, unggah foto otomatis ke WebP, dan panel admin berbasis Astro + MariaDB.

- [Panduan singkat untuk admin](docs/PANDUAN-ADMIN.md)
- [Panduan hosting dan publikasi](docs/HOSTING.md)
- [Topologi Jaringan Produksi](.agent-knowledge/dynamic/docs/prod/NETWORK-TOPOLOGY.md)
- [Panduan Deployment Produksi](.agent-knowledge/dynamic/docs/prod/DEPLOYMENT.md)

## Prasyarat

- **Node.js** `>=22.23.4` (diuji di lokal dan Node.js `24.24.0` di cPanel)
- **MariaDB** (menggunakan `mysql2/promise`)

## Pratinjau Lokal

Dari folder proyek:

```bash
npm ci
```

Siapkan file `.env` (jangan di-commit) berisi konfigurasi koneksi MariaDB dan akun admin, misalnya:

```env
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=aesluxindodb
AESLUX_SITE_URL=http://127.0.0.1:4322
AESLUX_ADMIN_INVITE=kode-invite-rahasia
```

Lalu jalankan server pengembangan:

```bash
npm run dev -- --host 127.0.0.1 --port 4322
```

Buka [beranda lokal](http://127.0.0.1:4322/), [Log In Admin](http://127.0.0.1:4322/login), atau [Daftar Admin](http://127.0.0.1:4322/daftar) (memerlukan `AESLUX_ADMIN_INVITE`). Mode demo tidak lagi tersedia; seluruh autentikasi menggunakan akun admin di MariaDB.

Untuk build produksi lokal:

```bash
ASTRO_TELEMETRY_DISABLED=1 npm run build
npm start
```

## Deploy di Shared Hosting (cPanel / LiteSpeed)

1. **Siapkan Database MariaDB:**
   - Buat database dan user di cPanel (**Manage My Databases**), lalu berikan **ALL PRIVILEGES** ke user tersebut.
   - Import dump MariaDB ke database produksi lewat **phpMyAdmin** atau Terminal.
2. **Clone Repositori di Luar `public_html`:**
   ```bash
   cd ~
   git clone https://github.com/Iwangggg/aeslux-web.git aeslux-web
   ```
3. **Konfigurasi Menu `Node.js` di cPanel:**
   - **Node.js version:** `24.24.0` (atau `>=22.23.4`)
   - **Application mode:** `Production`
   - **Application root:** `aeslux-web`
   - **Application URL:** `aesluxindo.my.id`
   - **Application startup file:** `dist/server/entry.mjs`
   - **Environment variables:** `AESLUX_SITE_URL=https://aesluxindo.my.id`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, serta `AESLUX_ADMIN_INVITE` (atau `AESLUX_ADMIN_USER` / `AESLUX_ADMIN_PASSWORD`).
   - Klik **CREATE**.
4. **Build di Terminal cPanel:**
   ```bash
   source /home/aesluxin/nodevenv/aeslux-web/24/bin/activate && cd /home/aesluxin/aeslux-web
   npm ci
   ASTRO_TELEMETRY_DISABLED=1 npm run build
   ```
5. **Pastikan `public_html` Bersih dari `index.html` Bawaan:**
   - Pindahkan atau hapus `~/public_html/index.html` jika masih ada agar LiteSpeed meneruskan `/` ke aplikasi Node.js melalui `~/public_html/.htaccess`.
   - Klik **RESTART** di menu **Node.js** cPanel, lalu akses `https://aesluxindo.my.id/`.

## Update Aplikasi via `git pull`

Setiap kali ada pembaruan di branch `main`, buka **Terminal** cPanel dan jalankan:

```bash
source /home/aesluxin/nodevenv/aeslux-web/24/bin/activate && cd /home/aesluxin/aeslux-web
git pull origin main
npm ci
ASTRO_TELEMETRY_DISABLED=1 npm run build
mkdir -p tmp && touch tmp/restart.txt
```

Setelah itu buka `https://aesluxindo.my.id/` (atau jalankan `curl -I https://aesluxindo.my.id/`) agar LiteSpeed mengaktifkan proses Node.js terbaru. Jika terjadi error, periksa `tail -n 50 ~/aeslux-web/stderr.log`.

## Struktur Proyek

| Lokasi | Isi |
| --- | --- |
| `src/pages` | Halaman toko, panel admin, dan rute API. |
| `src/components` dan `src/layouts` | Komponen dan tata letak antarmuka. |
| `src/lib` | Koneksi MariaDB (`database.ts`, `catalog-database.ts`), sesi (`mariadb-session.ts`), konversi WebP (`webp-upload.ts`), rate limiter, stok, pemesanan, akun, dan ekspor. |
| `src/middleware.ts` | Manajemen sesi admin (`adminWelcome`) dan security headers. |
| `public` | Logo dan aset gambar publik. |
| `scripts` | Skrip migrasi SQLite ke MariaDB (`migrate-sqlite-to-mariadb.mjs`). |
| `docs` | Petunjuk pemakaian admin dan deployment. |

Ikon marketplace berasal dari listing resmi. [Tokopedia](https://play.google.com/store/apps/details?gl=ID&hl=id&id=com.tokopedia.tkpd) · [TikTok](https://play.google.com/store/apps/details?hl=id&id=com.zhiliaoapp.musically)
