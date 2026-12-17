# Implementation Workflow 1: Migrate SQLite to MariaDB & Auto-Convert Photo Uploads to WebP

> **Status:** `COMPLETE`  
> **Target Outcome:** Replace embedded SQLite storage with MariaDB across the application and automatically convert uploaded images to WebP client-side before submission.  
> **Owner:** Engineering / Primary Implementation Agent  
> **References:**
> - [PRD.md](file:///home/ughway/Debiancode/Notmyprojects/AESLUX-Web/.agent-knowledge/dynamic/docs/dev/PRD.md)
> - [ARCHITECTURE.md](file:///home/ughway/Debiancode/Notmyprojects/AESLUX-Web/.agent-knowledge/dynamic/docs/dev/sdd/ARCHITECTURE.md)
> - [DATABASE.md](file:///home/ughway/Debiancode/Notmyprojects/AESLUX-Web/.agent-knowledge/dynamic/docs/dev/sdd/DATABASE.md)
> - [SAFE-OPERATIONS.md](file:///home/ughway/Debiancode/Notmyprojects/AESLUX-Web/.agent-knowledge/static/rules/SAFE-OPERATIONS.md)
> - [LESSON.md](file:///home/ughway/Debiancode/Notmyprojects/AESLUX-Web/.agent-knowledge/dynamic/reports/LESSON.md)

---

## 1. Objective and Scope

### Objective

1. **Database Overhaul (SQLite → MariaDB):** Replace `node:sqlite` (`DatabaseSync`) and SQLite-specific DDL/DML/triggers with an asynchronous MariaDB connection pool, schema, migrations, and transaction layer while preserving all catalog, stock reservation, order lifecycle, auth, review, and export behaviors.
2. **Auto-WebP Photo Upload:** Automatically convert selected/edited images to `image/webp` (quality `0.8`, matching the requested Canvas-to-WebP approach) in the browser before upload, with clear processing state and error handling, adapted to Astro + TypeScript (no React dependency required).

### In Scope

- Branch creation (`feature/mariadb-webp-upload`) from `main`/`develop` per `LESSON.md` before any code/dependency edits.
- Dependency addition (`mariadb` or `mysql2` driver, plus optional `.env` / config validation) per `SAFE-OPERATIONS.md`.
- Asynchronous `CatalogDatabase` / transaction abstraction in `src/lib/database.ts` and `src/lib/catalog-database.ts`.
- MariaDB DDL schema, indexes, triggers (`SIGNAL SQLSTATE '45000'`), seed logic, and idempotent migration/bootstrap script.
- Refactoring all `src/lib/*` and `src/pages/*` callers from synchronous SQLite calls to `async/await` MariaDB queries, plus replacing SQLite-specific SQL syntax (`COLLATE NOCASE`, `||`, `ON CONFLICT`, `PRAGMA`, `unixepoch()`, `strftime()`).
- Session driver migration on Node.js (e.g., MariaDB-backed `SessionDriver` or `fsLite` fallback) so sessions do not depend on SQLite.
- Client-side auto-WebP conversion in `src/lib/photo-editor.ts` (currently `"image/jpeg"`) and a shared auto-WebP upload helper (`src/lib/webp-upload.ts`) for all image upload forms (`tambah.astro`, `detail.astro`, `tampilan/[halaman].astro`, `akun.astro`, and `pesanan/detail.astro`).
- Updating living documentation (`DATABASE.md`, `TECHNOLOGYSTACK.md`, `ARCHITECTURE.md`, `SECURITY.md`, `docs/HOSTING.md`) and recording a task report.

### Out of Scope

- Migrating historical production data from an existing live SQLite/Durable Object instance (unless a separate data-migration script is requested).
- Rewriting the Astro frontend into React/Next.js (the WebP converter will be implemented in native TypeScript/DOM Canvas matching Astro's existing component architecture).
- Multi-role RBAC or new payment gateway integrations.

### Confirmed Decisions

1. **Deployment Target:** Shared hosting (Jagoan Hosting) with domain `https://aesluxindo.my.id` (Node.js + MariaDB). Cloudflare Workers / Durable Objects (`wrangler.jsonc`, `@astrojs/cloudflare`, `wrangler`, `src/cloudflare/*`) will be removed after migration is validated.
2. **MariaDB Driver:** `mysql2` (`mysql2/promise`).
3. **Database Migration & Demo Removal:** Back up `.aeslux/aeslux.sqlite`, migrate all schema/triggers/indexes and all existing records to MariaDB (`DB_NAME`), validate row counts table-by-table, and only after validation remove SQLite (`node:sqlite`) and Demo Mode (`AESLUX_PUBLIC_ADMIN_DEMO=1`).
4. **Auto-WebP Scope:** Includes all admin photo uploads (`tambah.astro`, `detail.astro`, `tampilan/[halaman].astro`, `akun.astro`) AND payment proof uploads (`pesanan/detail.astro`).

---

## 2. Staged Execution Plan

### Stage 1: Git Branching, Decisions & Dependency Setup

**Objective:** Lock architectural decisions, create a feature branch, and install the MariaDB client dependency safely.

1. Confirm Open Questions (Cloudflare vs. Node-only, driver choice, demo mode, payment-proof WebP scope).
2. Create and checkout a `feature/mariadb-webp-upload` branch per `LESSON.md` (never commit directly to `main`/`develop`).
3. Install the chosen MariaDB Node.js driver (`npm install mariadb` or `mysql2`) and verify `package.json` / `package-lock.json` per `SAFE-OPERATIONS.md`.
4. Define MariaDB connection environment variables (e.g., `AESLUX_DB_HOST`, `AESLUX_DB_PORT`, `AESLUX_DB_USER`, `AESLUX_DB_PASSWORD`, `AESLUX_DB_NAME` or `DATABASE_URL`) and update `src/env.d.ts`.

**Exit Criteria:**

- [ ] Feature branch checked out cleanly.
- [ ] MariaDB driver installed and TypeScript types resolve cleanly.

---

### Stage 2: MariaDB Schema, Pool & Async Database Layer

**Objective:** Replace `node:sqlite` (`DatabaseSync`) with an async MariaDB pool, schema, triggers, and transaction helper.

1. Design `src/lib/database.ts` with a MariaDB connection pool (`getPool()`) and `catalogTransaction(async (conn) => ...)` using `BEGIN` / `COMMIT` / `ROLLBACK`.
2. Translate `src/lib/catalog-database.ts` DDL to MariaDB:
   - `INTEGER PRIMARY KEY` → `BIGINT AUTO_INCREMENT PRIMARY KEY` (or `INT`)
   - `BLOB` → `LONGBLOB` / `MEDIUMBLOB` (for `image_bytes`, `hero_photo_chunks.bytes`, `admin_avatars.bytes`, `order_proofs.bytes`)
   - `TEXT` keys/emails/usernames → `VARCHAR(...)` with `utf8mb4_unicode_ci` (replaces `COLLATE NOCASE`)
   - `CHECK` constraints, `FOREIGN KEY`s (`ON DELETE CASCADE`), and indexes (`orders_by_status`, `order_items_by_product`, `order_reservations_by_client`, `admin_email`, `admin_google_sub`)
   - Triggers: `protect_orders_in_transit`, `protect_paid_orders`, `protect_reserved_stock` (`SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = ...`), and `capture_stock_movement` (`UTC_TIMESTAMP(3)`).
3. Replace SQLite-specific DML idioms in `src/lib/catalog-database.ts` and `seedCatalog`:
   - `INSERT ... ON CONFLICT DO UPDATE` → `INSERT ... ON DUPLICATE KEY UPDATE`
   - `INSERT ... ON CONFLICT DO NOTHING` / `UPDATE OR IGNORE ... RETURNING` → MariaDB `INSERT IGNORE` + explicit `SELECT`
   - `||` string concatenation in `src/lib/products.ts` → `CONCAT(...)`
   - `unixepoch() * 1000` in `reservedStockSql` → `UNIX_TIMESTAMP() * 1000`
4. Implement a MariaDB-backed Astro `SessionDriver` (or retain `fsLite` on Node.js) and update `astro.config.mjs` (and `src/cloudflare/*` if Cloudflare/Hyperdrive is kept, or remove obsolete SQLite-DO code if Node-only).

**Exit Criteria:**

- [ ] Schema initializes idempotently on a clean MariaDB database with all tables, indexes, triggers, and seed data.
- [ ] `src/lib/database.ts` has zero references to `node:sqlite`.

---

### Stage 3: Async Refactor of Domain Services & Astro Routes

**Objective:** Update all callers of `database()` and `catalogTransaction()` across `src/lib/` and `src/pages/` to `async/await`.

1. Update domain modules in `src/lib/`: `products.ts`, `orders.ts`, `reviews.ts`, `admin-auth.ts`, `admin-avatar.ts`, `hero-photo.ts`, `order-proof.ts`, `admin-preferences.ts`, `site-contact.ts`, `report-data.ts`, `stock-export.ts`, `report-pdf.ts`.
2. Update all SSR pages and API endpoints in `src/pages/` and `src/middleware.ts` to `await` async DB calls.
3. Verify `tsconfig.json` strict type checking (`npx astro check` / `tsc --noEmit`) passes with zero errors.

**Exit Criteria:**

- [ ] All `src/lib/` and `src/pages/` modules compile under `astro/tsconfigs/strict` with zero sync SQLite calls remaining.

---

### Stage 4: Client-Side Auto-WebP Photo Upload

**Objective:** Automatically convert uploaded images to `image/webp` (quality `0.8`) client-side across all upload forms.

1. Create a reusable client-side converter module `src/lib/webp-upload.ts`:
   - Reads selected `File` via `FileReader` / `createImageBitmap`, draws to `<canvas>`, and exports `canvas.toBlob(..., "image/webp", 0.8)` as a `File` named `<basename>.webp` with `type: "image/webp"`.
   - Shows a processing indicator (`Memproses WebP...`), disables submit during conversion, handles conversion errors gracefully, and updates the `<input type="file">` via `DataTransfer` (or `FormData` interception) so standard form submissions and JS `fetch` uploads both receive the `.webp` file.
2. Update `src/lib/photo-editor.ts` line 417 from `output.toBlob(resolve, "image/jpeg", .86)` to `output.toBlob(resolve, "image/webp", 0.8)` and update the output filename to `.webp`.
3. Wire `src/lib/webp-upload.ts` to image upload inputs in:
   - `src/pages/admin/tambah.astro` (`#imageInput`)
   - `src/pages/admin/detail.astro` (`#editImageFile`)
   - `src/pages/admin/pengaturan/tampilan/[halaman].astro` (`#heroPhoto`)
   - `src/pages/admin/pengaturan/akun.astro` (`#admin-avatar-file`)
   - `src/pages/admin/pesanan/detail.astro` (`#payment-proof`, if confirmed in Stage 1)
4. Verify server-side MIME detection in `src/lib/products.ts` (`RIFF....WEBP` magic-byte check), `admin-avatar.ts`, `hero-photo.ts`, and `order-proof.ts` accepts `image/webp` cleanly.

**Exit Criteria:**

- [ ] Uploading PNG/JPG/WebP through any wired input converts the payload to `image/webp` client-side before hitting the server.
- [ ] Editing/cropping via `PhotoEditor.astro` also exports `image/webp`.

---

### Stage 5: Verification, Living Docs & Task Report

**Objective:** Verify end-to-end functionality against a real MariaDB instance, update living docs, and record the task report.

1. Run `npx astro check` and `npm run build` (and `build:cloudflare` if applicable).
2. Verify against a running MariaDB instance: catalog seed, product CRUD + WebP photo upload/serve, 20-minute stock reservation & `protect_reserved_stock` trigger, order lifecycle & payment proof download, admin invite/login/password change, and PDF/Excel recap export.
3. Update `.agent-knowledge/dynamic/docs/dev/sdd/` (`DATABASE.md`, `TECHNOLOGYSTACK.md`, `ARCHITECTURE.md`, `SECURITY.md`) and `docs/HOSTING.md`, and create an ADR if a new durable architectural decision was made.
4. Create the next numbered task report in `.agent-knowledge/dynamic/reports/tasks/`.

**Exit Criteria:**

- [ ] Build, type check, and MariaDB integration checks pass.
- [ ] Living docs and task report reflect the final implemented state.

---

## 3. Dependencies, Risks, and Rollback

### Dependencies

- Running MariaDB 10.6+ / 11.x server (local or managed) for integration testing and production.
- Node.js `>=22.23.4` (`package.json`).
- User confirmation on Cloudflare Workers vs. Node.js-only target.

### Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Sync-to-async refactor misses an `await` on a DB query | Runtime `Promise` bugs or silent data corruption | Enable `astro/tsconfigs/strict` + `tsc --noEmit` so returning `Promise<T>` where `T` is expected fails type checking |
| SQLite trigger/upsert semantics differ in MariaDB | Reservation overselling or duplicate-key errors | Test `protect_reserved_stock`, `protect_paid_orders`, `protect_orders_in_transit`, and `capture_stock_movement` directly against MariaDB |
| Browser `canvas.toBlob("image/webp")` failure on unsupported/corrupt files | Blocked image upload | Catch conversion errors, show clear UI alert, and reset file input cleanly (as in the reference example) |
| Cloudflare Workers TCP incompatibility with standard MariaDB drivers | `build:cloudflare` or runtime failure | Clarify target in Stage 1 before modifying `src/cloudflare/*` |

### Rollback or Recovery

- All work is isolated on `feature/mariadb-webp-upload`; `main` remains untouched on the working SQLite implementation until verified and merged.

---

## 4. Verification and Acceptance Criteria

| Check | Method | Acceptance Criteria |
| --- | --- | --- |
| Static Type & Build Check | `npx astro check` & `npm run build` | Exit code `0` with zero TypeScript or Astro build errors |
| MariaDB Schema & Triggers | Integration test / SQL execution on MariaDB | All tables, indexes, and triggers (`SIGNAL SQLSTATE '45000'`) enforce constraints identically to SQLite |
| Client-Side WebP Conversion | Browser DevTools Network / `/api/photos/[id]` header check | Uploading a `.png` or `.jpg` sends `image/webp` in `FormData` and serves `Content-Type: image/webp` |
| Auth & Session Integrity | Manual / E2E login, register, password change, logout | Registered admin flows work against MariaDB `admin_accounts` |

---

## 5. Completion and Handoff

- [x] All staged exit criteria and acceptance criteria are met.
- [x] Relevant living documentation, ADRs, and specifications are updated or linked.
- [x] The task report records actual changes and verification results.

Complete. See task report `2-mariadb-and-webp-upload.md` and `ADR-001-mariadb-and-shared-hosting.md`.
