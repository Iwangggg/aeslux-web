# Network Topology — Jagoan Hosting (`aesluxin@trust`)

> **Server:** `trust` (Jagoan Hosting Shared Hosting, cPanel `138.0.40`)
> **Terakhir diperbarui:** 2026-12-18

---

## Network Overview

AESLUX-Web berjalan pada layanan shared hosting Jagoan Hosting untuk domain `https://aesluxindo.my.id`. Lalu lintas publik HTTPS ditangani oleh web server LiteSpeed (dengan SSL/TLS dan *Force HTTPS Redirect: On*) dan diteruskan ke runtime Node.js `24.24.0` (CloudLinux `nodevenv` / Passenger handler) melalui konfigurasi `.htaccess` di `/home/aesluxin/public_html/`. Aplikasi Node.js berkomunikasi secara lokal dengan server MariaDB di `localhost:3306`.

## Network Diagram

```text
Internet (HTTPS :443 / HTTP :80 -> Force HTTPS)
    │
    ▼
[LiteSpeed Web Server + SSL Termination] (aesluxindo.my.id)
    │ CloudLinux Passenger / lsnode (.htaccess -> PassengerAppRoot)
    ▼
[Node.js 24.24.0 Runtime] (/home/aesluxin/aeslux-web/dist/server/entry.mjs)
    │ TCP localhost:3306 (mysql2/promise pool, max 10 connections)
    ▼
[MariaDB Server] (database: aesluxin_dbprod)
```

## IP Addressing

| Server/Service | IP Address | Purpose |
|----------------|------------|---------|
| Shared Hosting (`trust`) | Managed by Jagoan Hosting (DNS A record `aesluxindo.my.id`) | Public endpoint, LiteSpeed + SSL termination, Node.js runtime |
| MariaDB Service | `localhost` / `127.0.0.1` | Local database server for `aesluxin_dbprod` |

## Ports & Services

### Inbound

| Port | Service | Source | Purpose |
|------|---------|--------|---------|
| 443 | LiteSpeed (HTTPS / HTTP/2 / HTTP/3) | Internet | Public web traffic (`aesluxindo.my.id`) |
| 80 | LiteSpeed (HTTP) | Internet | Redirects to HTTPS (`Force HTTPS Redirect: On`) |
| cPanel / Web Terminal | cPanel `138.0.40` | Authenticated admin | Hosting management, File Manager, Terminal |

### Internal

| Port / Socket | Service | Bind Address | Purpose |
|---------------|---------|--------------|---------|
| Managed by LiteSpeed (`lsnode`) | Node.js `24.24.0` (`dist/server/entry.mjs`) | Internal LiteSpeed / Passenger | Astro SSR app & API endpoints |
| 3306 | MariaDB | `localhost` / `127.0.0.1` | Application data & session store (`aesluxin_dbprod`) |

### Outbound

| Destination | Port | Purpose |
|-------------|------|---------|
| `localhost` / `127.0.0.1` | 3306 | MariaDB connection |
| `github.com` | 443 | `git clone` / `git pull` updates from `Iwangggg/aeslux-web` |
| `registry.npmjs.org` | 443 | `npm ci` package installation during build |

## Firewall Rules

Firewall jaringan dan proteksi host dikelola sepenuhnya oleh Jagoan Hosting pada level server shared hosting. Akses aplikasi hanya dibuka melalui LiteSpeed HTTP/HTTPS dan panel cPanel terautentikasi.

## Docker Networks

Tidak digunakan (deployment berjalan langsung di lingkungan shared hosting CloudLinux/cPanel tanpa container Docker).

## DNS Configuration

### External DNS

Domain `aesluxindo.my.id` dikelola melalui menu **DNS Setting** di cPanel Jagoan Hosting (`A Record`, `CNAME Record`, `MX Record`, `DNSSEC`).

## SSL/TLS Configuration

- **SSL/TLS:** Dikelola melalui fitur **Free SSL** di cPanel Jagoan Hosting.
- **HTTPS Enforcement:** `Force HTTPS Redirect` aktif (`On`) pada menu **Domains** untuk `aesluxindo.my.id`.
- **Cookie Security:** Aplikasi mengaktifkan `cookie.secure: true` secara default saat `NODE_ENV=production` (`astro.config.mjs`).
- **Security Headers:** Middleware (`src/middleware.ts`) menyisipkan `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, dan `Content-Security-Policy: frame-ancestors 'none'`.

## Routing & Load Balancing

### LiteSpeed / CloudLinux Node.js Routing

File `/home/aesluxin/public_html/.htaccess` mengarahkan seluruh request `/` ke runtime Node.js:

| Domain/Path | Target | Purpose |
|-------------|--------|---------|
| `https://aesluxindo.my.id/` | `/home/aesluxin/aeslux-web` (`dist/server/entry.mjs`) | Astro SSR storefront, admin panel, dan API |

Catatan operasional: file statis default `index.html` di `~/public_html/` harus dipindahkan/dihapus agar LiteSpeed tidak melayaninya sebelum handler Node.js.

## Network Security

### Security Measures

1. Source code aplikasi, `.git`, dan konfigurasi disimpan di luar `public_html` (`/home/aesluxin/aeslux-web`) sehingga tidak dapat diakses langsung via HTTP.
2. Koneksi database terbatas pada `localhost` dengan user terdedikasi (`aesluxin_userprod`) yang diberi hak akses hanya ke `aesluxin_dbprod`.
3. `POST /api/feedback` memvalidasi header `Origin` same-origin.
4. Rate limiting in-memory aktif untuk endpoint login, registrasi, dan feedback.
5. `Force HTTPS Redirect` aktif di cPanel dan cookie sesi menggunakan flag `Secure` di production.

## Network Troubleshooting

| Issue | Symptoms | Solution |
|-------|----------|----------|
| Halaman default hosting masih muncul | `https://aesluxindo.my.id` menampilkan `index.html` Jagoan Hosting | Pastikan `~/public_html/index.html` sudah dipindah/dihapus dan `~/public_html/.htaccess` berisi blok `CLOUDLINUX PASSENGER CONFIGURATION` |
| HTTP 500 dari LiteSpeed | `"aesluxindo.my.id is currently unable to handle this request"` | Periksa `~/aeslux-web/stderr.log` (umumnya izin/kredensial DB atau build belum dijalankan) |
| Perubahan setelah build belum tampil | Aplikasi masih menjalankan kode lama | Jalankan `touch ~/aeslux-web/tmp/restart.txt` atau klik **RESTART** di menu Node.js cPanel, lalu akses ulang URL untuk memicu LiteSpeed |

### Diagnostic Commands

```bash
curl -I https://aesluxindo.my.id/
tail -n 50 ~/aeslux-web/stderr.log
cat ~/public_html/.htaccess
```

## Network Monitoring

| Tool | Purpose |
|------|---------|
| `~/aeslux-web/stderr.log` | Application runtime & database error logs |
| `~/logs/` | LiteSpeed access & SSL logs (`aesluxindo.my.id-*.gz`) |
| `curl -I https://aesluxindo.my.id/` | Quick HTTP status & security header verification |

**Last Updated:** 2026-12-18
**Maintained by:** Operations / Repository Maintainer
