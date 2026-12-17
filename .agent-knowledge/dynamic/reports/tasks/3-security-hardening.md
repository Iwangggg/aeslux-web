# 3 — Security Hardening from Pre-Launch Audit

Date: 2026-12-17

## Checklist

- [x] Created `feature/security-hardening` branch
- [x] Added bounded rate limiting for `POST /login`, `POST /api/admin/session`, `POST /daftar`, and `POST /api/feedback`
- [x] Added `Origin` validation on `POST /api/feedback`
- [x] Added global security headers in `src/middleware.ts` (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Content-Security-Policy: frame-ancestors 'none'`, `Strict-Transport-Security` on HTTPS)
- [x] Hardened session cookie `secure` default for production in `astro.config.mjs`
- [x] Restricted `products.imageUrl` to HTTPS only and disabled `demoAdmin` default fallback
- [x] Verified production build and live server security responses

## Change Description

Implemented the remediations identified in `securityudit.md` on `feature/security-hardening`. Note: transitive dependency advisories (`exceljs` → `unzipper`/`glob`/`uuid` and `astro` → `svgo` → `css-what`) remain documented in `securityudit.md` because `npm audit fix --force` would downgrade `astro` and `exceljs` to breaking older versions; `exceljs` is only used for server-side export generation, not parsing untrusted `.xlsx` input.

## Modified Files

- `src/lib/rate-limit.ts` — add (bounded fixed-window rate limiter)
- `src/pages/api/admin/session.ts` — edit (rate limiting on `POST`)
- `src/pages/login.astro` — edit (rate limiting on `POST`)
- `src/pages/daftar.astro` — edit (rate limiting on `POST`)
- `src/pages/api/feedback.ts` — edit (`Origin` check + rate limiting on `POST`)
- `src/middleware.ts` — edit (global security headers)
- `astro.config.mjs` — edit (production `cookie.secure` default)
- `src/lib/products.ts` — edit (HTTPS-only `imageUrl` validation)
- `src/lib/admin-auth.ts` — edit (disable `demoAdmin` default fallback)
- `.agent-knowledge/dynamic/reports/tasks/3-security-hardening.md` — add

## Review

- Result: All code-level security findings fixed and verified.
- Verification:
  - `ASTRO_TELEMETRY_DISABLED=1 npm run build`: exited `0` (`592ms`).
  - Live server smoke test (`dist/server/entry.mjs`): `GET /` returned `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Content-Security-Policy: frame-ancestors 'none'`; cross-origin `POST /api/feedback` returned `403`; 11th failed `POST /api/admin/session` returned `429`.
- Follow-up: Commit and push `feature/security-hardening` upon user approval.

## UAT (User Acceptance Test) Verification

| # | Test | Result |
| --- | --- | --- |
| 1 | Production Astro build (`npm run build`) | Pass |
| 2 | Global security headers on `GET /` | Pass |
| 3 | Cross-origin rejection (`403`) on `POST /api/feedback` | Pass |
| 4 | Brute-force throttling (`429`) on `POST /api/admin/session` | Pass |
