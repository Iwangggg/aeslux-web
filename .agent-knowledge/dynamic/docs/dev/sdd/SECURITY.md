# Security Baseline — Aesluxindo (AESLUX-Web)

> **Status:** `CURRENT` — Evidenced from `astro*.config.mjs`, `src/middleware.ts`, `src/cloudflare/*`, `src/lib/*`, `src/pages/admin/pesanan/bukti.ts`, and `integrations/account-mail.gs`.
> **Scope:** Security controls, secret handling, audit logging, monitoring, and privileged access. For auth flows and access matrices, see `AUTHENTICATION.md` and `AUTHORIZATION.md`.

---

## 1. Security Controls

| Control Area | Implementation | Evidence |
| --- | --- | --- |
| **Transport & Host Security** | Cloudflare Worker redirects `http://*.workers.dev` to `https://` (`308`); Astro `security.allowedDomains` restricts host/origin to `localhost`, `127.0.0.1` (Node), and `AESLUX_SITE_URL` | `src/cloudflare/worker.ts`, `astro.config.mjs`, `astro.cloudflare.config.mjs` |
| **Cache & Indexing Isolation** | `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow` applied to `/admin/*`, `/login`, `/daftar`, `/logout`, `/auth/google/*`, demo sessions, and admin-viewed store pages | `src/middleware.ts` |
| **Payment Proof Sandboxing** | `/admin/pesanan/bukti` serves binary proofs with `Content-Security-Policy: default-src 'none'; sandbox`, `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy: same-origin`, `Cache-Control: private, no-store`, and UUID regex validation | `src/pages/admin/pesanan/bukti.ts` |
| **Request Size & Abuse Bounds** | Worker & Node adapter enforce upload limits (`maxPhotoRequestBytes` / 3 MB photo limit; 6 MB Node `bodySizeLimit`; 4,096-byte cap on `/api/order-request`; 8,192-byte cap on `account-mail.gs`) | `src/cloudflare/worker.ts`, `astro.config.mjs`, `src/pages/api/order-request.ts`, `integrations/account-mail.gs` |
| **Webhook Integrity & Replay Protection** | `AccountEmailOutbox` signs JSON payloads with HMAC-SHA256 (`base64url`); `account-mail.gs` verifies signature in constant time, enforces ±300s `sentAt` window, and deduplicates via `LockService` + `aeslux_account_<id>` property | `src/cloudflare/account-email.ts`, `integrations/account-mail.gs` |
| **URL Validation** | `AccountEmailOutbox` restricts webhook URL to `^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$` | `src/cloudflare/account-email.ts` |

---

## 2. Secret Handling

| Secret / Config Variable | Purpose | Storage / Injection |
| --- | --- | --- |
| `AESLUX_ADMIN_INVITE` | One-time registration secret (only SHA-256 `invite_hash` stored in DB) | Host/env secret |
| `AESLUX_ADMIN_PASSWORD` / `AESLUX_ADMIN_USER` | Optional Node.js fallback admin credentials | Host/env secret (never stored in SQLite) |
| `AESLUX_GOOGLE_CLIENT_ID` / `AESLUX_GOOGLE_CLIENT_SECRET` | Google OAuth2 client credentials | Host/env secret |
| `AESLUX_ACCOUNT_MAIL_KEY` / `AESLUX_STOCK_MAIL_KEY` | HMAC-SHA256 shared key between Cloudflare Worker and Google Apps Script | Cloudflare Worker secret + Apps Script `PropertiesService` |
| `AESLUX_CATALOG_BOOTSTRAP` | Optional initial catalog JSON for Cloudflare DO | Cloudflare Worker env/secret |
| `AESLUX_DATA_DIR` | Node.js SQLite & session directory (created with mode `0o700`) | Host/env config (`src/lib/database.ts`) |

---

## 3. Audit, Monitoring & Privileged Access

- **Stock Audit Trail:** Every change to `products.stock` is automatically recorded in `stock_movements` (`product_code`, `product_name`, `previous_stock`, `new_stock`, `happened_at`) by the `capture_stock_movement` SQLite trigger (`src/lib/catalog-database.ts`).
- **Account Security Notifications:** On Cloudflare, `admin_accounts` inserts, password changes, and username/email updates trigger `account_email_outbox` rows (`registered`, `password`, `profile`, `previous_email`), notifying both new and previous email addresses on email change (`src/cloudflare/account-email.ts`).
- **Error Logging & Monitoring:** Application errors in endpoints such as `POST /api/admin/products` log to `console.error` while returning sanitized Indonesian error messages to clients. Operational monitoring relies on host/Cloudflare Worker logs (`docs/HOSTING.md`).
- **Privileged Access:** Account creation after initial setup requires an active admin session plus re-entering the current admin's password (`addAdmin` in `src/lib/admin-auth.ts`).
