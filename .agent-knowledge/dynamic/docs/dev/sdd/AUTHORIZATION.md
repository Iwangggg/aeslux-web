# Authorization Design — Aesluxindo (AESLUX-Web)

> **Status:** `CURRENT` — Evidenced from `src/middleware.ts`, `src/lib/admin-auth.ts`, and all route handlers under `src/pages/`.
> **Scope:** Access-control model, resource scope, integration permissions, and API enforcement. For authentication flows, see `AUTHENTICATION.md`.

---

## 1. Access-Control Model

- **Binary Privilege Model (No Multi-Role RBAC/ABAC):** Codebase inspection confirms there are no `roles`, `permissions`, or tenant columns in `admin_accounts` (`src/lib/catalog-database.ts`). All authenticated administrators share identical full access to catalog, stock, orders, proofs, reviews, and settings.
- **Account-Type Distinction:**
  - **Registered DB Admin (`accountId` present):** Full admin access + permitted to change own password, update profile/email, and upload profile avatar (`/admin/pengaturan/akun`, `/admin/pengaturan/foto-profil`).
  - **Env Fallback Admin (`accountId` absent):** Full store/catalog/order admin access, but blocked (`403`) from DB-backed password/profile mutations (`src/pages/admin/pengaturan/akun.astro`).
  - **Demo Session (`adminDemo` when `AESLUX_PUBLIC_ADMIN_DEMO=1`):** Scoped to an isolated `:memory:` SQLite database (`withDemoDatabase`); allowed on storefront, `/admin/*`, `/api/admin/products`, `/api/contact`, `/api/feedback`, and `/api/photos/*`.

---

## 2. Route & API Enforcement Matrix

| Endpoint / Route Pattern | Access Level | Enforcement Mechanism | Source |
| --- | --- | --- | --- |
| `/`, `/katalog`, `/kontak`, `/tentang`, `/bantuan` | Public | Open SSR; `Vary: Cookie` added | `src/middleware.ts` |
| `GET /api/products`, `GET /api/photos/[id]` | Public | Open read-only catalog/photo endpoints | `src/pages/api/products.ts`, `src/pages/api/photos/[id].ts` |
| `POST /api/order-request` | Public (Same-Origin) | Rejects cross-origin `Origin !== url.origin` (`403`), enforces `form-urlencoded` (`415`) and `<=4096` bytes (`413`) | `src/pages/api/order-request.ts` |
| `/admin`, `/admin/*` (incl. `/admin/pesanan/bukti`, `/admin/pesanan/notifikasi.json`) | Admin (or Demo) | `src/middleware.ts` checks `session?.get("admin")` or `demo`; unauthenticated requests redirect to `/login` | `src/middleware.ts` |
| `POST /api/admin/products` | Admin (or Demo) | Handler checks `inDemoDatabase() \|\| session?.get("admin")`; returns `401` if missing | `src/pages/api/admin/products.ts` |
| `GET /api/admin/rekap-stok` | Admin Only | Handler checks `session?.get("admin")`; returns `401` if missing (also gated by `AESLUX_STOCK_EXPORT !== "0"`) | `src/pages/api/admin/rekap-stok.ts` |
| `POST /api/contact`, `POST /api/feedback` | Admin (or Demo) | Handler checks `inDemoDatabase() \|\| session?.get("admin")` (`401`); public feedback submission permitted only when `!original` | `src/pages/api/contact.ts`, `src/pages/api/feedback.ts` |
| `/admin/pengaturan/akun` (profile/password POST) | Registered DB Admin | Handler checks `canEditProfile` / `profile` (`accountId`), returning `403` otherwise | `src/pages/admin/pengaturan/akun.astro` |

---

## 3. Integration Permissions

- **Google OAuth:** Requests minimal `["openid", "email"]` scopes (`src/pages/auth/google/index.ts`); does not grant access unless `email` matches an existing pre-registered `admin_accounts` row (no open self-signup via Google).
- **Google Apps Script (`integrations/account-mail.gs`):** Authorized solely by HMAC-SHA256 signature (`AESLUX_ACCOUNT_MAIL_KEY`) and restricted to sending predefined account-event emails (`registered`, `password`, `profile`, `previous_email`).
