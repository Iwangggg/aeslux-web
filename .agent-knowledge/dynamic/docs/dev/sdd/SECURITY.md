# Security Baseline — Aesluxindo (AESLUX-Web)

> **Status:** `CURRENT` — Evidenced from `astro.config.mjs`, `src/middleware.ts`, `src/lib/*`, `src/pages/api/*`, and `src/pages/admin/pesanan/bukti.ts`.
> **Scope:** Security controls, secret handling, audit logging, monitoring, and privileged access. For auth flows and access matrices, see `AUTHENTICATION.md` and `AUTHORIZATION.md`.

---

## 1. Security Controls

| Control Area | Implementation | Evidence |
| --- | --- | --- |
| **Transport & Host Security** | LiteSpeed `Force HTTPS Redirect: On` (`aesluxindo.my.id`), `Strict-Transport-Security` on HTTPS, and Astro `security.allowedDomains` restricting host/origin to `localhost`, `127.0.0.1`, and `AESLUX_SITE_URL` | `astro.config.mjs`, `src/middleware.ts` |
| **Security Response Headers** | Global `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Content-Security-Policy: frame-ancestors 'none'` | `src/middleware.ts` |
| **Cache & Indexing Isolation** | `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow` applied to `/admin/*`, `/login`, `/daftar`, `/logout`, `/auth/google/*`, and admin-viewed store pages | `src/middleware.ts` |
| **Payment Proof Sandboxing** | `/admin/pesanan/bukti` serves binary proofs with `Content-Security-Policy: default-src 'none'; sandbox`, `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy: same-origin`, `Cache-Control: private, no-store`, and UUID regex validation | `src/pages/admin/pesanan/bukti.ts` |
| **Request Size, CSRF & Rate Limits** | Node adapter enforces `bodySizeLimit: 6 * 1024 * 1024` (`maxPhotoRequestBytes` 3 MB photo cap); `POST /api/order-request` & `POST /api/feedback` enforce same-origin `Origin`; `checkRateLimit` bounds auth/register/feedback attempts (`429`) | `astro.config.mjs`, `src/lib/rate-limit.ts`, `src/pages/api/order-request.ts`, `src/pages/api/feedback.ts`, `src/pages/api/admin/session.ts` |
| **URL Validation** | Product `imageUrl` validates `https:` URLs only (`src/lib/products.ts`) | `src/lib/products.ts` |

---

## 2. Secret Handling

| Secret / Config Variable | Purpose | Storage / Injection |
| --- | --- | --- |
| `AESLUX_ADMIN_INVITE` | One-time registration secret (only SHA-256 `invite_hash` stored in DB) | Host/env secret |
| `AESLUX_ADMIN_PASSWORD` / `AESLUX_ADMIN_USER` | Optional fallback admin credentials | Host/env secret (never stored in MariaDB) |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MariaDB connection pool credentials | Host/env secret (`src/lib/database.ts`) |
| `AESLUX_GOOGLE_CLIENT_ID` / `AESLUX_GOOGLE_CLIENT_SECRET` | Google OAuth2 client credentials | Host/env secret |

---

## 3. Audit, Monitoring & Privileged Access

- **Stock Audit Trail:** Every change to `products.stock` is automatically recorded in `stock_movements` (`product_code`, `product_name`, `previous_stock`, `new_stock`, `happened_at`) by the `capture_stock_movement` MariaDB trigger (`src/lib/catalog-database.ts`).
- **Error Logging & Monitoring:** Application errors in endpoints such as `POST /api/admin/products` log to `console.error` (captured in `~/aeslux-web/stderr.log` in cPanel/LiteSpeed production) while returning sanitized Indonesian error messages to clients.
- **Privileged Access:** Account creation after initial setup requires an active admin session plus re-entering the current admin's password (`addAdmin` in `src/lib/admin-auth.ts`).
