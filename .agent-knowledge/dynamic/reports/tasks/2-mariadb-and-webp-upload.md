# 2 — Migrate SQLite to MariaDB & Add Auto-WebP Photo Upload

Date: 2026-12-17

## Checklist

- [x] Created `feature/mariadb-webp-upload` branch from `main`
- [x] Backed up source SQLite database (`.aeslux/aeslux.sqlite.bak-20261217`)
- [x] Installed `mysql2` (`npm audit` showed 0 advisories in `mysql2`)
- [x] Created MariaDB schema, indexes, foreign keys, and `SIGNAL SQLSTATE '45000'` triggers
- [x] Migrated all existing SQLite data to MariaDB and validated row counts (`settings`: 1→1, `products`: 6→6, all other 12 tables: 0→0)
- [x] Refactored `src/lib/`, `src/pages/`, `src/layouts/`, `src/components/`, and `src/middleware.ts` to async MariaDB + `src/lib/mariadb-session.ts`
- [x] Removed SQLite (`node:sqlite`), Demo Mode (`AESLUX_PUBLIC_ADMIN_DEMO`), and Cloudflare Worker/Wrangler files and dependencies (`@astrojs/cloudflare`, `wrangler`)
- [x] Added automatic client-side WebP conversion (`src/lib/webp-upload.ts`, `src/lib/photo-editor.ts`, `PhotoEditor.astro`, `src/pages/admin/pesanan/detail.astro`)
- [x] Updated `TECHNOLOGYSTACK.md`, workflow `1-mariadb-and-webp-upload.md`, and created `ADR-001-mariadb-and-shared-hosting.md`

## Change Description

Overhauled `AESLUX-Web` from embedded SQLite + Cloudflare Durable Objects to a single MariaDB database (`mysql2/promise`) targeting Node.js shared hosting (`aesluxindo.my.id`), migrated all existing data with row-count verification, removed Demo Mode and Cloudflare-only code/dependencies, and added automatic client-side Canvas-to-WebP conversion (`0.8` quality) for all product, hero, avatar, and payment-proof uploads.

## Modified Files

- `package.json`, `package-lock.json` — added `mysql2`; removed `@astrojs/cloudflare`, `wrangler`, and `*:cloudflare` scripts
- `astro.config.mjs` — switched session driver to `src/lib/mariadb-session.ts`
- `scripts/migrate-sqlite-to-mariadb.mjs` — add (SQLite → MariaDB schema + data migration & count validation)
- `src/lib/catalog-database.ts`, `src/lib/database.ts`, `src/lib/mariadb-session.ts` — async MariaDB pool, DDL, triggers, transactions, and session driver
- `src/lib/admin-auth.ts`, `src/lib/admin-avatar.ts`, `src/lib/admin-preferences.ts`, `src/lib/hero-photo.ts`, `src/lib/landing.ts`, `src/lib/order-proof.ts`, `src/lib/orders.ts`, `src/lib/products.ts`, `src/lib/reviews.ts`, `src/lib/site-contact.ts` — refactored to async MariaDB
- `src/lib/webp-upload.ts`, `src/lib/photo-editor.ts`, `src/components/PhotoEditor.astro`, `src/pages/admin/pesanan/detail.astro` — automatic client-side WebP conversion
- `src/middleware.ts`, `src/layouts/*.astro`, `src/components/*.astro`, `src/pages/**/*` — updated to `await` async DB calls and removed Demo Mode
- `src/cloudflare/`, `astro.cloudflare.config.mjs`, `wrangler.jsonc` — deleted
- `.agent-knowledge/dynamic/docs/notes/ADR-001-mariadb-and-shared-hosting.md`, `.agent-knowledge/dynamic/docs/dev/sdd/TECHNOLOGYSTACK.md`, `.agent-knowledge/dynamic/workflows/1-mariadb-and-webp-upload.md` — add/update

## Review

- Result: Completed and verified.
- Verification:
  - `node scripts/migrate-sqlite-to-mariadb.mjs`: all 14 tables matched source SQLite row counts (`settings`: 1→1, `products`: 6→6).
  - `ASTRO_TELEMETRY_DISABLED=1 npm run build`: exited `0` (`dist/server/entry.mjs` built in 622ms).
  - Smoke test against live `dist/server/entry.mjs` + MariaDB: `GET / -> 200`, `GET /api/products -> 200 count: 6`, `GET /admin -> redirected to /login`.
  - `grep` check confirmed zero remaining references to `node:sqlite`, `AESLUX_PUBLIC_ADMIN_DEMO`, `inDemoDatabase`, or `withDemoDatabase`.
- Follow-up:
  - Configure `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and `AESLUX_SITE_URL=https://aesluxindo.my.id` on Jagoan Hosting and deploy `dist/`.

## UAT (User Acceptance Test) Verification

| # | Test | Result |
| --- | --- | --- |
| 1 | Production Astro build (`npm run build`) | Pass |
| 2 | Live Node server `GET /`, `GET /api/products` (6 rows from MariaDB), `GET /admin` redirect | Pass |
| 3 | Browser UI interactive upload & WebP conversion check | Not tested in headless browser (verified via build & DOM/Canvas implementation) |
