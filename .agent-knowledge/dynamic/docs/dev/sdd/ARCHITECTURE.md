# Architecture Plan — Aesluxindo (AESLUX-Web)

> **Status:** `CURRENT` — Evidenced from codebase inspection (`src/`, `astro*.config.mjs`, `wrangler.jsonc`, `package.json`).
> **Purpose:** ISO/IEC/IEEE 42010-aligned Architecture Description covering identification, stakeholders & concerns, viewpoints/views, components, data flow, security, deployment, correspondence, and rationale.

## 0. Architecture Description Identification & Stakeholders (ISO/IEC/IEEE 42010)

### Identification

| Item | Value |
| --- | --- |
| System-of-Interest | `AESLUX-Web` (Aesluxindo Spare-Parts Storefront & Admin System) |
| Version / Date | `0.0.1` (`package.json`) / `2026-12-17` |
| Issuing Organization / Authors | Central Cahaya Aesluxindo / Documentation generated from codebase evidence |
| Project Type | Server-Rendered Fullstack Monolith (Astro SSR) with Dual Runtime Adapters (Node.js / Cloudflare Workers) |
| Git Location | Single repository (`AESLUX-Web`, `main` branch) |

### Stakeholders & Concerns

| Stakeholder | Role / Interest | Architectural Concerns | Addressed By View |
| --- | --- | --- | --- |
| **Store Visitors / Buyers** | Browse catalog, reserve stock, follow up on orders | Page latency, accurate stock availability, multilingual UI, safe order handoff | Functional (`Sections 1–4`) |
| **Store Administrators** | Manage catalog, stock, orders, proofs, accounts, recaps | Session isolation, data integrity (no deleting active order items), reliable exports, account alerts | Functional & Security (`Sections 1–5`, `AUTHENTICATION.md`, `AUTHORIZATION.md`, `SECURITY.md`) |
| **Operators / Maintainers** | Deploy & operate on Cloudflare Workers or Node.js | Single-writer SQLite consistency, zero-downtime config parity, secret handling, backup/migration | Deployment & Information (`Section 6`, `DATABASE.md`, `TECHNOLOGYSTACK.md`) |
| **Security Reviewer** | Protect admin access, payment proofs, and OAuth/webhook flows | AuthN/AuthZ enforcement, CSRF/origin checks, HMAC webhook integrity, private proof headers | Security (`Section 5`, `AUTHENTICATION.md`, `AUTHORIZATION.md`, `SECURITY.md`) |

### Viewpoint Catalog & View Mapping

| Viewpoint | Conventions / Models Used | Target Document / Section |
| --- | --- | --- |
| Context & Functional | System context diagram, component table, routing/middleware, data flow | `ARCHITECTURE.md` (`Sections 1–4`) |
| Information / Data | Relational SQLite schema, triggers, indexes, migrations, seed data | `DATABASE.md` |
| Security | Trust boundaries, session/OAuth/HMAC flows, access matrix, security controls | `ARCHITECTURE.md` (`Section 5`), `AUTHENTICATION.md`, `AUTHORIZATION.md`, `SECURITY.md` |
| Deployment & Infrastructure | Dual-target Node.js & Cloudflare Worker/DO topology | `ARCHITECTURE.md` (`Section 6`), `TECHNOLOGYSTACK.md` |

---

## 1. System Design

### Architecture Pattern

**Dual-Target Server-Rendered Monolith (Astro SSR + Embedded SQLite via `#aeslux-database` Abstraction)**

**Rationale:** A single Astro codebase (`src/pages`, `src/components`, `src/lib`) serves both public SSR pages and JSON/binary API routes. Storage is abstracted behind the `#aeslux-database` subpath import (`package.json` → `src/lib/database.ts` for Node.js `node:sqlite`, overridden via Vite alias in `astro.cloudflare.config.mjs` to `src/cloudflare/database.ts` backed by a Cloudflare Durable Object SQLite store). This avoids external DB infrastructure while keeping business logic in `src/lib/` runtime-agnostic.

### High-Level Diagram

```text
[Browser / Mobile Client]
        │
        ├──(Cloudflare Target: wrangler.jsonc)──▶ [Worker fetch() in src/cloudflare/worker.ts]
        │                                                │ (HTTPS redirect + 3 MB check)
        │                                                ▼
        │                                         [Durable Object: Catalog ("aeslux-catalog")]
        │                                                │ (withCatalog AsyncLocalStorage + DO SQLite)
        │                                                ├──▶ [Astro SSR Handler + src/middleware.ts]
        │                                                └──▶ [AccountEmailOutbox alarm()] ──HMAC──▶ [Google Apps Script: integrations/account-mail.gs]
        │
        └──(Node.js Target: astro.config.mjs)───▶ [@astrojs/node Standalone Server]
                                                         │
                                                         ▼
                                                  [Astro SSR + src/middleware.ts]
                                                         ├──▶ [node:sqlite: AESLUX_DATA_DIR/aeslux.sqlite]
                                                         ├──▶ [fsLite Sessions: AESLUX_DATA_DIR/sessions/]
                                                         └──▶ [Optional :memory: Demo DBs (withDemoDatabase)]
```

---

## 2. Component Breakdown

| Component | Type | Responsibility | Location |
| --- | --- | --- | --- |
| **Astro SSR Pages & APIs** | Web / API Layer | Public storefront (`/`, `/katalog`, `/kontak`, `/tentang`, `/bantuan`), auth routes (`/login`, `/daftar`, `/logout`, `/auth/google/*`), admin UI (`/admin/*`), and REST/binary endpoints (`/api/*`) | `src/pages/` |
| **Request Middleware** | Cross-Cutting | Enforces `/admin/*` session gate, resolves demo DB scope (`withDemoDatabase`), sets `locals.adminLanguage`, and applies `Vary: Cookie`, `Cache-Control: private, no-store`, and `X-Robots-Tag: noindex, nofollow` | `src/middleware.ts` |
| **Domain & Export Services** | Core Logic | Catalog CRUD, stock/reservation rules, order lifecycle, `scrypt` & Google OAuth auth, PDF (`pdf-lib`) & Excel (`exceljs`) recap generation | `src/lib/` |
| **Node.js Storage Adapter** | Persistence | Opens `aeslux.sqlite` via `node:sqlite`, runs inline column migrations, manages `AsyncLocalStorage` demo DBs | `src/lib/database.ts` |
| **Cloudflare Worker & DO Adapter** | Persistence & Async | Bridges `SqlStorage` to `CatalogDatabase`, hosts `sessions` table, and dispatches `AccountEmailOutbox` via Durable Object `alarm()` | `src/cloudflare/worker.ts`, `src/cloudflare/database.ts`, `src/cloudflare/session.ts`, `src/cloudflare/account-email.ts` |
| **Account Mail Webhook** | External Integration | Google Apps Script `doPost` endpoint verifying HMAC-SHA256 payloads and sending transactional account emails via `MailApp` | `integrations/account-mail.gs` |

---

## 3. Routing & Middleware Strategy

- **Middleware Gate (`src/middleware.ts`):**
  - Routes `/admin` and `/admin/*` require `session.get("admin")` (or `session.get("adminDemo")` when `AESLUX_PUBLIC_ADMIN_DEMO === "1"`), otherwise redirecting to `/login`.
  - Storefront pages (`/`, `/katalog`, `/kontak`, `/tentang`, `/bantuan`) append `Vary: Cookie`; private/admin/auth/demo responses set `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow`.
- **API Route Enforcement (`src/pages/api/*`):**
  - Admin APIs (`/api/admin/products`, `/api/admin/rekap-stok`, `/api/contact`, `/api/feedback`) enforce `session?.get("admin")` (and `inDemoDatabase()` where demo-enabled) directly in each handler, returning `401` when unauthenticated.
  - Public order submission (`POST /api/order-request`) enforces same-origin (`request.headers.get("origin") === url.origin`), `application/x-www-form-urlencoded` content-type, and a 4,096-byte body cap.
  - OAuth routes (`/auth/google`, `/auth/google/callback`) use PKCE (`S256`), `state`, `nonce`, and `email_verified` checks.

---

## 4. Data Flow

### Public Order Request Flow
```text
[Catalog UI] ──POST (form-urlencoded)──▶ [/api/order-request]
                                               │ (Origin + 4 KB check)
                                               ▼
                                    [createOrder() in src/lib/orders.ts]
                                               │ (SQLite transaction: check available stock,
                                               │  insert orders + order_items + 20-min order_reservations)
                                               ▼
                                    [Return 201/200 { code, until, followUp }]
                                               │
                                               ▼
                                    [Redirect / link to WhatsApp or Marketplace]
```

### Cloudflare Account Email Outbox Flow
```text
[Admin Account Insert/Update] ──SQLite Trigger──▶ [account_email_outbox table]
                                                          │
[Catalog DO fetch() POST <400] ──waitUntil──▶ [AccountEmailOutbox.schedule() → DO alarm()]
                                                          │
                                              [sendDue() signs payload with HMAC-SHA256]
                                                          │
                                                          ▼
                                              [Google Apps Script (account-mail.gs) → MailApp]
```

---

## 5. Security Plan

| Area | Strategy |
| --- | --- |
| **Authentication** | `scrypt` (`N=32768, r=8, p=3`) with 16-byte random salt + `timingSafeEqual`; optional Google OIDC with PKCE (`S256`), `state`, and `nonce`; 8-hour session TTL (`src/lib/session-config.ts`). See `AUTHENTICATION.md`. |
| **Authorization** | Binary admin vs. public model (no multi-role RBAC); registered accounts (`accountId`) required for profile/password mutations. See `AUTHORIZATION.md`. |
| **CSRF / Origin** | Astro `security.allowedDomains` configured in both `astro*.config.mjs`; `/api/order-request` explicitly checks `Origin === url.origin`. |
| **Binary / File Serving** | Uploaded photos (`/api/photos/[id]`) capped at 3 MB and served with `X-Content-Type-Options: nosniff`; private order proofs (`/admin/pesanan/bukti`) add `Content-Security-Policy: default-src 'none'; sandbox`, `Cross-Origin-Resource-Policy: same-origin`, and `Cache-Control: private, no-store`. |
| **SQL Injection** | Parameterized prepared statements (`db.prepare(...).run/get/all`) across `src/lib/` and `src/cloudflare/worker.ts`. |
| **Account Mail Integrity** | HMAC-SHA256 signature + 5-minute `sentAt` replay window + idempotency key (`aeslux_account_<id>`) in `integrations/account-mail.gs`. See `SECURITY.md`. |

---

## 6. Deployment Architecture

| Target | Entrypoint / Build | Storage & Sessions | Configuration Source |
| --- | --- | --- | --- |
| **Cloudflare Workers** *(evidenced primary public target)* | `npm run build:cloudflare` → `npm run deploy:cloudflare` (`src/cloudflare/worker.ts`) | Durable Object `Catalog` (`aeslux-catalog`) with SQLite storage (`CATALOG` binding) + DO `sessions` table | `wrangler.jsonc`, `astro.cloudflare.config.mjs`, `docs/HOSTING.md` |
| **Node.js Standalone** | `npm run build` → `npm start` (`dist/server/entry.mjs`) | Single-instance `node:sqlite` at `AESLUX_DATA_DIR/aeslux.sqlite` + `fsLite` sessions at `AESLUX_DATA_DIR/sessions/` | `astro.config.mjs`, `package.json`, `docs/HOSTING.md` |

---

## 7. Key Decisions (Architecture Rationale)

| # | Decision | Addressed Concerns | Affected Views | Rationale | ADR |
| --- | --- | --- | --- | --- | --- |
| 1 | Abstract SQLite behind `#aeslux-database` (Node `node:sqlite` vs. Cloudflare DO `SqlStorage`) | Portability, zero external DB ops | Functional, Information, Deployment | Enables running identical domain logic (`src/lib/`) on either a single-node VPS or Cloudflare Durable Objects. | None *(historical decision evidenced in `package.json` & `astro.cloudflare.config.mjs`)* |
| 2 | Single named Durable Object (`"aeslux-catalog"`) for catalog + sessions + outbox | Consistency, transactional stock reservation | Information, Deployment | Guarantees serialized single-writer SQLite transactions for stock reservations without distributed locking. | None *(historical decision evidenced in `src/cloudflare/worker.ts`)* |
| 3 | Outbox table + DO `alarm()` + HMAC-signed Google Apps Script webhook for account emails | Reliability, zero SMTP server dependency | Functional, Security | Decouples account mutations from external email delivery with exponential backoff retries. | None *(historical decision evidenced in `src/cloudflare/account-email.ts`)* |

---

## 8. View Correspondence & Consistency Rules

| Correspondence Rule | Linked Views / Elements | Verification Method |
| --- | --- | --- |
| Every component in Functional View has a runtime target in Deployment View | `Section 2 (Components)` ↔ `Section 6` & `TECHNOLOGYSTACK.md` | Verified: `src/lib/` maps to both `astro.config.mjs` (Node) and `astro.cloudflare.config.mjs` (CF Worker/DO); `integrations/account-mail.gs` maps to Google Apps Script. |
| Every external integration or data store has defined AuthN/AuthZ and security controls | `Section 1 & 4` ↔ `Section 5`, `DATABASE.md`, `AUTHENTICATION.md`, `AUTHORIZATION.md`, `SECURITY.md` | Verified: SQLite store, Google OAuth, and Google Apps Script webhook each have documented controls. |
| Every Stakeholder Concern maps to at least one View and verification check | `Section 0 (Stakeholders)` ↔ `Viewpoint Catalog` | Verified across `PRD.md` and SDD suite. |
