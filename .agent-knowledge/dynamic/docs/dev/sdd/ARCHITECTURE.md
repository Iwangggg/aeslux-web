# Architecture Plan — Aesluxindo (AESLUX-Web)

> **Status:** `CURRENT` — Evidenced from codebase inspection (`src/`, `astro.config.mjs`, `package.json`, and production deployment on Jagoan Hosting).
> **Purpose:** ISO/IEC/IEEE 42010-aligned Architecture Description covering identification, stakeholders & concerns, viewpoints/views, components, data flow, security, deployment, correspondence, and rationale.

## 0. Architecture Description Identification & Stakeholders (ISO/IEC/IEEE 42010)

### Identification

| Item | Value |
| --- | --- |
| System-of-Interest | `AESLUX-Web` (Aesluxindo Spare-Parts Storefront & Admin System) |
| Version / Date | `0.0.1` (`package.json`) / `2026-12-18` |
| Issuing Organization / Authors | Central Cahaya Aesluxindo / Documentation generated from codebase evidence |
| Project Type | Server-Rendered Fullstack Monolith (Astro SSR + `@astrojs/node` standalone + MariaDB) |
| Git Location | Single repository (`AESLUX-Web`, `main` branch) |

### Stakeholders & Concerns

| Stakeholder | Role / Interest | Architectural Concerns | Addressed By View |
| --- | --- | --- | --- |
| **Store Visitors / Buyers** | Browse catalog, reserve stock, follow up on orders | Page latency, accurate stock availability, multilingual UI, safe order handoff | Functional (`Sections 1–4`) |
| **Store Administrators** | Manage catalog, stock, orders, proofs, accounts, recaps | Session isolation, data integrity (no deleting active order items), reliable exports, account alerts | Functional & Security (`Sections 1–5`, `AUTHENTICATION.md`, `AUTHORIZATION.md`, `SECURITY.md`) |
| **Operators / Maintainers** | Deploy & operate on Jagoan Hosting (cPanel/LiteSpeed + Node.js + MariaDB) | Pool consistency, `git pull` deploy workflow, secret handling, backup/migration | Deployment & Information (`Section 6`, `DATABASE.md`, `TECHNOLOGYSTACK.md`, `../prod/DEPLOYMENT.md`) |
| **Security Reviewer** | Protect admin access, payment proofs, and OAuth/webhook flows | AuthN/AuthZ enforcement, CSRF/origin checks, HMAC webhook integrity, private proof headers | Security (`Section 5`, `AUTHENTICATION.md`, `AUTHORIZATION.md`, `SECURITY.md`) |

### Viewpoint Catalog & View Mapping

| Viewpoint | Conventions / Models Used | Target Document / Section |
| --- | --- | --- |
| Context & Functional | System context diagram, component table, routing/middleware, data flow | `ARCHITECTURE.md` (`Sections 1–4`) |
| Information / Data | Relational MariaDB schema, triggers, indexes, migrations, seed data | `DATABASE.md` |
| Security | Trust boundaries, session/OAuth/rate-limit flows, access matrix, security controls | `ARCHITECTURE.md` (`Section 5`), `AUTHENTICATION.md`, `AUTHORIZATION.md`, `SECURITY.md` |
| Deployment & Infrastructure | Node.js standalone + LiteSpeed + MariaDB topology | `ARCHITECTURE.md` (`Section 6`), `TECHNOLOGYSTACK.md`, `../prod/DEPLOYMENT.md` |

---

## 1. System Design

### Architecture Pattern

**Server-Rendered Monolith (Astro SSR + MariaDB via `#aeslux-database` Abstraction)**

**Rationale:** A single Astro codebase (`src/pages`, `src/components`, `src/lib`) serves both public SSR pages and JSON/binary API routes on `@astrojs/node` (`mode: "standalone"`). Storage is abstracted behind the `#aeslux-database` subpath import (`package.json` → `src/lib/database.ts` using `mysql2/promise` against MariaDB), keeping domain logic in `src/lib/` clean and maintainable.

### High-Level Diagram

```text
[Browser / Mobile Client]
        │ HTTPS (Force HTTPS Redirect)
        ▼
[LiteSpeed Web Server (cPanel / Passenger)]
        │ dist/server/entry.mjs
        ▼
[@astrojs/node Standalone Server + src/middleware.ts]
        ├──▶ [MariaDB Pool (src/lib/database.ts, mysql2/promise)]
        └──▶ [MariaDB Sessions (src/lib/mariadb-session.ts -> sessions table)]
```

---

## 2. Component Breakdown

| Component | Type | Responsibility | Location |
| --- | --- | --- | --- |
| **Astro SSR Pages & APIs** | Web / API Layer | Public storefront (`/`, `/katalog`, `/kontak`, `/tentang`, `/bantuan`), auth routes (`/login`, `/daftar`, `/logout`, `/auth/google/*`), admin UI (`/admin/*`), and REST/binary endpoints (`/api/*`) | `src/pages/` |
| **Request Middleware** | Cross-Cutting | Enforces `/admin/*` session gate, consumes one-time `adminWelcome` flag, sets `locals.adminLanguage`, and applies `Vary: Cookie`, `Cache-Control: private, no-store`, `X-Robots-Tag`, and security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `CSP`, `HSTS`) | `src/middleware.ts` |
| **Domain & Export Services** | Core Logic | Catalog CRUD, stock/reservation rules, order lifecycle, `scrypt` & Google OAuth auth, rate limiting (`rate-limit.ts`), WebP upload helper (`webp-upload.ts`), PDF (`pdf-lib`) & Excel (`exceljs`) recap generation | `src/lib/` |
| **MariaDB Storage & Session Adapters** | Persistence | Connects to MariaDB via `mysql2/promise` pool (`database.ts`), runs schema initialization (`catalog-database.ts`), and persists Astro sessions in `sessions` (`mariadb-session.ts`) | `src/lib/database.ts`, `src/lib/catalog-database.ts`, `src/lib/mariadb-session.ts` |

---

## 3. Routing & Middleware Strategy

- **Middleware Gate (`src/middleware.ts`):**
  - Routes `/admin` and `/admin/*` require `session.get("admin")`, otherwise redirecting to `/login`.
  - Consumes `session.delete("adminWelcome")` on `GET /admin*` before response finalization so the onboarding tour prompts only once after login.
  - Storefront pages (`/`, `/katalog`, `/kontak`, `/tentang`, `/bantuan`) append `Vary: Cookie`; private/admin/auth responses set `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow`; all responses receive `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Content-Security-Policy: frame-ancestors 'none'` (plus `Strict-Transport-Security` on HTTPS).
- **API Route Enforcement (`src/pages/api/*`):**
  - Admin APIs (`/api/admin/products`, `/api/admin/rekap-stok`, `/api/contact`) enforce `session?.get("admin")` directly in each handler, returning `401` when unauthenticated.
  - Public order submission (`POST /api/order-request`) and feedback (`POST /api/feedback`) enforce same-origin `Origin`; `/api/order-request` enforces `application/x-www-form-urlencoded` and a 4,096-byte body cap; `/api/feedback` enforces rate limiting for public submissions and admin session for editing existing entries.
  - OAuth routes (`/auth/google`, `/auth/google/callback`) use PKCE (`S256`), `state`, `nonce`, and `email_verified` checks.

---

## 4. Data Flow

### Public Order Request Flow
```text
[Catalog UI] ──POST (form-urlencoded)──▶ [/api/order-request]
                                               │ (Origin + 4 KB check)
                                               ▼
                                    [createOrder() in src/lib/orders.ts]
                                               │ (MariaDB transaction: check available stock,
                                               │  insert orders + order_items + 20-min order_reservations)
                                               ▼
                                    [Return 201/200 { code, until, followUp }]
                                               │
                                               ▼
                                    [Redirect / link to WhatsApp or Marketplace]
```

---

## 5. Security Plan

| Area | Strategy |
| --- | --- |
| **Authentication** | `scrypt` (`N=32768, r=8, p=3`) with 16-byte random salt + `timingSafeEqual`; optional Google OIDC with PKCE (`S256`), `state`, and `nonce`; 8-hour session TTL (`src/lib/session-config.ts`). See `AUTHENTICATION.md`. |
| **Authorization** | Binary admin vs. public model (no multi-role RBAC); registered accounts (`accountId`) required for profile/password mutations. See `AUTHORIZATION.md`. |
| **CSRF / Origin** | Astro `security.allowedDomains` configured in `astro.config.mjs`; `/api/order-request` and `/api/feedback` explicitly check `Origin === url.origin`. |
| **Binary / File Serving** | Uploaded photos (`/api/photos/[id]`) capped at 3 MB, converted client-side to WebP (`0.8` quality), and served with `X-Content-Type-Options: nosniff`; private order proofs (`/admin/pesanan/bukti`) add `Content-Security-Policy: default-src 'none'; sandbox`, `Cross-Origin-Resource-Policy: same-origin`, and `Cache-Control: private, no-store`. |
| **SQL Injection** | Parameterized prepared statements (`?` placeholders via `mysql2/promise`) across `src/lib/`. |
| **Rate Limiting & Headers** | Bounded in-memory rate limiting (`src/lib/rate-limit.ts`) on login, registration, and feedback; global security headers in `src/middleware.ts`. See `SECURITY.md`. |

---

## 6. Deployment Architecture

| Target | Entrypoint / Build | Storage & Sessions | Configuration Source |
| --- | --- | --- | --- |
| **Node.js Standalone (Jagoan Hosting cPanel/LiteSpeed)** | `npm run build` → `dist/server/entry.mjs` (`npm start` locally) | Centralized MariaDB (`mysql2/promise` pool) + `sessions` table (`src/lib/mariadb-session.ts`) | `astro.config.mjs`, `package.json`, `.agent-knowledge/dynamic/docs/prod/DEPLOYMENT.md` |

---

## 7. Key Decisions (Architecture Rationale)

| # | Decision | Addressed Concerns | Affected Views | Rationale | ADR |
| --- | --- | --- | --- | --- | --- |
| 1 | Migrate from SQLite & Cloudflare Workers to centralized MariaDB (`mysql2/promise`) on Node.js shared hosting | Shared hosting compatibility, centralized persistence | Functional, Information, Deployment | Enables deployment on Jagoan Hosting cPanel/LiteSpeed with `git pull` updates and centralized `sessions` + catalog storage. | `ADR-001` |

---

## 8. View Correspondence & Consistency Rules

| Correspondence Rule | Linked Views / Elements | Verification Method |
| --- | --- | --- |
| Every component in Functional View has a runtime target in Deployment View | `Section 2 (Components)` ↔ `Section 6` & `TECHNOLOGYSTACK.md` | Verified: `src/lib/` and `src/pages/` map to `astro.config.mjs` (`@astrojs/node` standalone) + MariaDB. |
| Every external integration or data store has defined AuthN/AuthZ and security controls | `Section 1 & 4` ↔ `Section 5`, `DATABASE.md`, `AUTHENTICATION.md`, `AUTHORIZATION.md`, `SECURITY.md` | Verified: MariaDB store, `sessions` table, and Google OAuth each have documented controls. |
| Every Stakeholder Concern maps to at least one View and verification check | `Section 0 (Stakeholders)` ↔ `Viewpoint Catalog` | Verified across `PRD.md` and SDD suite. |
