# Product Requirements Document — Aesluxindo (AESLUX-Web)

> **Status:** `CURRENT` — Evidenced by existing implementation in `src/`, `astro*.config.mjs`, `wrangler.jsonc`, and `docs/`.
> **Purpose:** Single source of truth for product vision, user stories, implemented capabilities, and open questions.

---

## 1. Product Vision

### Elevator Pitch

Aesluxindo (`AESLUX-Web`) is a server-rendered spare-parts catalog, order-request, and store administration web application for **Central Cahaya Aesluxindo**, supporting dual deployment on Node.js (SQLite) and Cloudflare Workers (Durable Objects with SQLite).

### Problem Statement

Central Cahaya Aesluxindo needs a unified public storefront to showcase spare parts, accept time-bounded stock-reserved order requests routed to WhatsApp or external marketplaces, and provide an authenticated admin panel for inventory, order fulfillment, customer reviews, store settings, and PDF/Excel stock recaps—without requiring an external database server.

### Target Users

| Role | Description | Primary Need |
| --- | --- | --- |
| **Store Visitor / Buyer** | Public customer browsing `/`, `/katalog`, `/kontak`, `/tentang`, `/bantuan` | Search/filter spare parts, check live availability, and initiate an order via WhatsApp or marketplace link with a 20-minute stock reservation |
| **Store Administrator** | Authenticated operator accessing `/admin/*` and `/api/admin/*` | Manage products, photos, stock levels, featured slots, orders, payment proofs, reviews, store contact/hero settings, and download PDF/Excel recaps |
| **Demo Visitor** *(optional mode)* | Unauthenticated user when `AESLUX_PUBLIC_ADMIN_DEMO=1` is enabled on Node.js | Explore catalog and admin workflows in an isolated, ephemeral `:memory:` SQLite session without affecting production data |

---

## 2. User Stories / Use Cases

### Epic 1: Public Storefront & Order Reservation

| ID | User Story | Priority | Acceptance Criteria | Status |
| --- | --- | --- | --- | --- |
| `US-001` | As a Store Visitor, I want to browse and search spare parts on `/katalog` and `/api/products` so that I can check prices and stock availability. | `P0` | Catalog lists products with availability calculation (`stock` minus active `pending` reservations); supports search and pagination. | **Evidenced** (`src/pages/katalog.astro`, `src/pages/api/products.ts`, `src/lib/products.ts`) |
| `US-002` | As a Store Visitor, I want to submit an order request via `/api/order-request` so that stock is held for 20 minutes and I am routed to WhatsApp or a configured marketplace. | `P0` | Same-origin `POST` creates a `pending` order and `order_reservations` row, enforces stock availability, and returns `code`, `until`, and `followUp` URL. | **Evidenced** (`src/pages/api/order-request.ts`, `src/lib/orders.ts`) |
| `US-003` | As a Store Visitor, I want to view the landing page, featured products, customer feedback, location map, and switch UI language/theme. | `P1` | Storefront renders `/` with featured slots (1–3), reviews, contact links, and persists language/theme preferences via `/api/preferences/*`. | **Evidenced** (`src/pages/index.astro`, `src/pages/api/preferences/language.ts`, `src/pages/api/preferences/theme.ts`) |

### Epic 2: Admin Catalog, Stock & Order Management

| ID | User Story | Priority | Acceptance Criteria | Status |
| --- | --- | --- | --- | --- |
| `US-004` | As a Store Administrator, I want to create, edit, and delete products and upload photos (up to 3 MB) so that the catalog stays accurate. | `P0` | Authenticated `POST /api/admin/products` updates `products`, increments `revision`, and stores validated image bytes served at `/api/photos/[id]`. DB triggers block deleting products with active `paid`/`shipped` undelivered orders. | **Evidenced** (`src/pages/api/admin/products.ts`, `src/lib/products.ts`, `src/lib/catalog-database.ts`) |
| `US-005` | As a Store Administrator, I want to manage orders, statuses (`pending`, `paid`, `shipped`, `cancelled`), tracking, fulfillment method, and payment proofs. | `P0` | Admin pages under `/admin/pesanan/*` manage order lifecycle; `/admin/pesanan/bukti` serves private payment proofs with strict `CSP` and `private, no-store` headers. | **Evidenced** (`src/pages/admin/pesanan/*`, `src/lib/orders.ts`, `src/lib/order-proof.ts`) |
| `US-006` | As a Store Administrator, I want to download a full store recap in PDF or Excel format so that I can audit stock, movements, orders, and reviews offline. | `P1` | Authenticated `GET /api/admin/rekap-stok` generates PDF (`pdf-lib` + `DejaVuSans.ttf`) or `.xlsx` (`exceljs`) unless disabled via `AESLUX_STOCK_EXPORT=0`. | **Evidenced** (`src/pages/api/admin/rekap-stok.ts`, `src/lib/report-pdf.ts`, `src/lib/stock-export.ts`, `src/lib/site-features.ts`) |

### Epic 3: Admin Identity, Settings & Migration

| ID | User Story | Priority | Acceptance Criteria | Status |
| --- | --- | --- | --- | --- |
| `US-007` | As a Store Administrator, I want to register via invite code, sign in with username/password or Google OAuth, and manage additional admin accounts and profile avatars. | `P0` | `/daftar` supports one-time `AESLUX_ADMIN_INVITE` registration; `/login` and `/auth/google/*` authenticate sessions (8h TTL); `/admin/pengaturan/akun` and `/admin/pengaturan/admin-baru` manage credentials and admins. | **Evidenced** (`src/lib/admin-auth.ts`, `src/lib/google-auth.ts`, `src/pages/daftar.astro`, `src/pages/auth/google/*`) |
| `US-008` | As a Store Administrator, I want to import legacy browser-stored catalog/review data and configure contact links, hero photo, and featured slots. | `P1` | `/admin/pengaturan/*` pages update `settings`, `featured_products`, `hero_photo_chunks`, and import legacy data. | **Evidenced** (`src/pages/admin/pengaturan/*`, `README.md`) |

---

## 3. Feature List

### Implemented Core Features (Current State)

| # | Feature | Description | Epic |
| --- | --- | --- | --- |
| 1 | Public Catalog & Search | Server-rendered storefront (`/`, `/katalog`, `/kontak`, `/tentang`, `/bantuan`), search, pagination, and `/api/products` | Epic 1 |
| 2 | Order Request & 20-Min Reservation | `/api/order-request` validates stock, creates `order_reservations`, and generates WhatsApp/marketplace follow-up URLs | Epic 1 |
| 3 | Multi-Language & Theme Preferences | 10+ language JSON packs (`src/lib/languages/`), English admin pack (`src/lib/admin-en.json`), and theme toggle | Epic 1 |
| 4 | Admin Product & Photo CRUD | `/admin/barang`, `/admin/tambah`, `/admin/detail`, `/api/admin/products`, `/api/photos/[id]` | Epic 2 |
| 5 | Stock Tracking & Movement Audit | `stock`, `min_stock`, `stock_movements` trigger, and `/admin/stok` | Epic 2 |
| 6 | Order Lifecycle & Payment Proofs | `/admin/pesanan/*`, delivery confirmation, private `/admin/pesanan/bukti` viewer/downloader, and `/admin/pesanan/notifikasi.json` | Epic 2 |
| 7 | PDF & Excel Store Recap | `/api/admin/rekap-stok` exporting stock, orders, movements, and reviews (toggleable via `AESLUX_STOCK_EXPORT`) | Epic 2 |
| 8 | Admin Auth, Google OAuth & Account Mail | `scrypt` password auth, one-time invite registration, Google OIDC PKCE login, and Cloudflare Durable Object outbox → Google Apps Script (`integrations/account-mail.gs`) | Epic 3 |

### Stated Intent / Drift & Unverified Areas

| # | Item | Source | Status / Note |
| --- | --- | --- | --- |
| 1 | Marketplace Seller API integration | `docs/HOSTING.md` (line 52) | **Post-MVP / Planned:** Marketplace orders are currently recorded manually in `/admin/pesanan/baru` until seller APIs are connected. |
| 2 | Android APK wrapper | `docs/HOSTING.md` (line 44) | **External / Unverified in this repo:** Mentioned as consuming `AESLUX_SITE_URL`, no APK source exists in `AESLUX-Web`. |
| 3 | `DESIGN.md` (Raycast dark-mode spec) | `DESIGN.md` | **Drift / Reference mismatch:** Root `DESIGN.md` describes a Raycast near-black (`#07080a`) UI, which does not match the implemented Aesluxindo storefront/admin CSS in `src/styles/`. |

---

## 4. Constraints & Assumptions

### Constraints

- **Runtime:** Node.js `>=22.23.4` (`package.json` `engines.node`) using built-in `node:sqlite` (`DatabaseSync`), or Cloudflare Workers with `nodejs_compat` and Durable Objects (`wrangler.jsonc`).
- **Single-writer SQLite topology:** Node.js deployment must run as a single instance against a persistent volume (`AESLUX_DATA_DIR/aeslux.sqlite`); Cloudflare deployment routes all requests to a single named Durable Object (`env.CATALOG.getByName("aeslux-catalog")`).
- **Upload limits:** Product/request photo payload capped at 3 MB (`maxPhotoRequestBytes` in `src/lib/photo-limits.ts`, enforced in `src/cloudflare/worker.ts` and `astro.config.mjs` `bodySizeLimit: 6 * 1024 * 1024`).

### Assumptions

- **HTTPS in production:** Secure session cookies (`astro.cloudflare.config.mjs` sets `secure: true`; `astro.config.mjs` sets `secure: site?.protocol === "https:"`) and Google OAuth require `AESLUX_SITE_URL` to be an `https://` origin.
- **Open Question:** Confirm whether `DESIGN.md` should be replaced with Aesluxindo's actual visual design system or kept as an external reference.

---

## 5. Success Metrics

| Metric | Target | Measurement Method |
| --- | --- | --- |
| Order reservation integrity | Zero oversold `pending` reservations | SQLite `protect_reserved_stock` trigger and `AvailabilityError` handling in `src/lib/orders.ts` |
| Admin endpoint protection | 100% of `/admin/*` and `/api/admin/*` require valid session (except explicit demo mode) | Middleware redirect (`src/middleware.ts`) + handler-level `401`/`403` checks |
| Build & deployment parity | Both `npm run build` (Node) and `npm run build:cloudflare` (CF) succeed | CI/manual build verification (note: automated test suite is currently absent in repo) |

---

## 6. Out of Scope

- Direct in-app payment gateway processing (orders route to WhatsApp or external marketplace links; payment proofs are uploaded/recorded manually).
- Multi-tenant store isolation or multi-role RBAC (all authenticated admins share uniform administrative privileges).
- Automated marketplace seller API synchronization (noted as future work in `docs/HOSTING.md`).
