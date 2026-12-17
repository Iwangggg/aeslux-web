# Deployment — Jagoan Hosting (`aesluxin@trust`)

> **Terakhir diperbarui:** 2026-12-18

---

## Overview

AESLUX-Web di-deploy ke shared hosting Jagoan Hosting (`aesluxin@trust`, cPanel `138.0.40`, LiteSpeed Web Server) menggunakan strategi **pull-based manual deployment** dari repositori GitHub `Iwangggg/aeslux-web` (branch `main`). Aplikasi berjalan menggunakan CloudLinux Node.js Selector (`24.24.0`, mode `Production`) dengan database MariaDB lokal (`aesluxin_dbprod`).

## Deployment Strategy

| Item | Value |
|------|-------|
| Strategy | `pull-based` (`git pull origin main` di Terminal cPanel) |
| Automation | Manual trigger via cPanel Terminal & Node.js Selector UI |
| Frequency | On-demand saat ada rilis/perubahan di `main` |
| Rollback | `git checkout <previous_commit>` + rebuild + restart via `tmp/restart.txt` |
| Downtime | Brief downtime saat build/restart (`tmp/restart.txt` pada request berikutnya) |

## Initial Server Setup

1. **Database MariaDB:**
   - Buat database `aesluxin_dbprod` dan user `aesluxin_userprod` di cPanel (**Manage My Databases**).
   - Hubungkan user ke database (`Add User to Database`) dengan **ALL PRIVILEGES**.
   - Import dump data awal ke `aesluxin_dbprod` via phpMyAdmin atau Terminal.
2. **Clone Repositori di Luar `public_html`:**
   ```bash
   cd ~
   git clone https://github.com/Iwangggg/aeslux-web.git aeslux-web
   ```
3. **Konfigurasi Node.js Selector di cPanel:**
   - **Node.js version:** `24.24.0` (memenuhi syarat `>=22.23.4`)
   - **Application mode:** `Production` (otomatis mengisi `NODE_ENV=production`)
   - **Application root:** `aeslux-web` (`/home/aesluxin/aeslux-web`)
   - **Application URL:** `aesluxindo.my.id`
   - **Application startup file:** `dist/server/entry.mjs`
   - **Environment variables:** `AESLUX_SITE_URL`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, serta `AESLUX_ADMIN_INVITE` / `AESLUX_ADMIN_USER` / `AESLUX_ADMIN_PASSWORD`.
4. **Pastikan `public_html` bersih dari `index.html` bawaan:**
   - Pindahkan atau hapus `~/public_html/index.html` agar LiteSpeed meneruskan `/` ke konfigurasi Passenger di `~/public_html/.htaccess`.

### Git Authentication

Repositori `https://github.com/Iwangggg/aeslux-web.git` bersifat publik sehingga `git clone` dan `git pull` berjalan via HTTPS tanpa kredensial tambahan.

### Setup Verification

```bash
source /home/aesluxin/nodevenv/aeslux-web/24/bin/activate && cd /home/aesluxin/aeslux-web
git fetch origin
git log --oneline -5
```

## Manual Deployment

### Application Deploy Steps (`git pull` Update Workflow)

```bash
source /home/aesluxin/nodevenv/aeslux-web/24/bin/activate && cd /home/aesluxin/aeslux-web
git pull origin main
npm ci
ASTRO_TELEMETRY_DISABLED=1 npm run build
mkdir -p tmp && touch tmp/restart.txt
curl -I https://aesluxindo.my.id/
```

*(Catatan: pada LiteSpeed, cPanel menampilkan peringatan `LiteSpeed applies application restarts through restart.txt; activation is deferred and is not verified by the Passenger API.` — ini normal; proses Node.js aktif/di-restart saat request HTTP pertama masuk, misalnya saat menjalankan `curl -I` atau membuka browser.)*

### Database Migration

Aplikasi menjalankan `createTables` secara otomatis saat startup bila tabel belum ada (`src/lib/catalog-database.ts`). Untuk perubahan skema yang memerlukan migrasi data manual:
1. Backup database terlebih dahulu melalui phpMyAdmin atau `mysqldump`.
2. Jalankan skrip migrasi yang telah disetujui sebelum me-restart aplikasi.

## Deployment Checklist

### Pre-Deployment

- [ ] Perubahan sudah diuji dan di-merge ke `main` di `Iwangggg/aeslux-web`
- [ ] Backup database `aesluxin_dbprod` tersedia sebelum perubahan besar/skema DB
- [ ] Environment variables di cPanel Node.js Selector sesuai kebutuhan rilis

### During Deployment

- [ ] Aktifkan `nodevenv` (`source /home/aesluxin/nodevenv/aeslux-web/24/bin/activate`)
- [ ] Jalankan `git pull origin main` di `/home/aesluxin/aeslux-web`
- [ ] Jalankan `npm ci` dan `ASTRO_TELEMETRY_DISABLED=1 npm run build` tanpa error
- [ ] Restart aplikasi (`touch tmp/restart.txt` atau tombol **RESTART** di cPanel Node.js)

### Post-Deployment

- [ ] Verifikasi `curl -I https://aesluxindo.my.id/` mengembalikan `HTTP/2 200` dan security headers
- [ ] Buka `https://aesluxindo.my.id` dan uji alur katalog, upload WebP, serta `/login`
- [ ] Periksa `tail -n 50 ~/aeslux-web/stderr.log` untuk memastikan tidak ada error runtime/DB

## Rollback Procedures

### Application Rollback

```bash
source /home/aesluxin/nodevenv/aeslux-web/24/bin/activate && cd /home/aesluxin/aeslux-web
git log --oneline -5
git checkout <previous_commit>
npm ci
ASTRO_TELEMETRY_DISABLED=1 npm run build
mkdir -p tmp && touch tmp/restart.txt
```

### Database Rollback

Sebelum menjalankan perubahan skema destruktif pada `aesluxin_dbprod`, ekspor backup SQL terlebih dahulu melalui phpMyAdmin atau Terminal. Jika terjadi kegagalan migrasi, hentikan aplikasi dari menu Node.js cPanel, restore dump backup setelah mendapat otorisasi pemilik sistem, lalu jalankan ulang aplikasi.

## Environment Management

### Environment Variables and Secrets

- Variabel environment produksi disimpan di menu **Node.js -> Environment variables** di cPanel (dan/atau file `.env` non-tracked di server jika diperlukan; `src/lib/database.ts` memanggil `process.loadEnvFile?.()` saat startup).
- **Dilarang** meng-commit file `.env`, password database, atau `AESLUX_ADMIN_*` ke repositori Git.
- Variabel utama yang diperlukan di production:
  - `NODE_ENV=production`
  - `AESLUX_SITE_URL=https://aesluxindo.my.id`
  - `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
  - `AESLUX_ADMIN_INVITE` (atau `AESLUX_ADMIN_USER` / `AESLUX_ADMIN_PASSWORD`)

## Deployment Windows

| Window | Time | Purpose |
|--------|------|---------|
| Regular Deploy | On-demand | Update fitur/perbaikan via `git pull` |
| Emergency Deploy | Anytime | Perbaikan bug kritis atau patch keamanan |

## Monitoring During Deployment

### What to Monitor

- `~/aeslux-web/stderr.log` untuk error aplikasi dan koneksi MariaDB
- `~/logs/` untuk log akses dan SSL LiteSpeed
- Status respons HTTP (`curl -I https://aesluxindo.my.id/`)

## Common Deployment Issues

| Issue | Symptoms | Safe Response |
|-------|----------|---------------|
| `node: command not found` di Terminal | Terminal belum mengaktifkan `nodevenv` | Jalankan `source /home/aesluxin/nodevenv/aeslux-web/24/bin/activate` |
| Halaman bawaan hosting muncul di `/` | `~/public_html/index.html` masih ada | Pindahkan/hapus `~/public_html/index.html` dan restart |
| HTTP 500 `Access denied for user` | User DB belum diberi privilege ke `aesluxin_dbprod` atau `DB_PASSWORD` salah | Cek **Manage My Databases -> Add User to Database (ALL PRIVILEGES)** dan samakan `DB_PASSWORD` di Node.js Selector |
| Restart LiteSpeed tampak tertunda | Warning Passenger API di cPanel | Akses `https://aesluxindo.my.id/` agar LiteSpeed memicu startup proses Node.js |

**Last Updated:** 2026-12-18
**Maintained by:** Operations / Repository Maintainer
