# Authentication Design — Aesluxindo (AESLUX-Web)

> **Status:** `CURRENT` — Evidenced from `src/lib/admin-auth.ts`, `src/lib/google-auth.ts`, `src/lib/mariadb-session.ts`, `src/lib/rate-limit.ts`, `src/lib/session-config.ts`, `src/middleware.ts`, `src/pages/auth/google/*`, `src/pages/login.astro`, `src/pages/daftar.astro`, and `src/pages/logout.ts`.
> **Scope:** Human and service identities, authentication flows, sessions/cookies, and credential lifecycle. For access control policy, see `AUTHORIZATION.md`.

---

## 1. Identity Types

| Identity Type | Source / Storage | Identifier | Notes |
| --- | --- | --- | --- |
| **Registered Admin** | `admin_accounts` MariaDB table | `username` (`utf8mb4_unicode_ci`), `accountId` (`invite_hash`), optional `google_sub` | Supports password change, profile/email edit, avatar upload, and Google OAuth linking |
| **Environment Fallback Admin** | `AESLUX_ADMIN_USER` (default `admin`) + `AESLUX_ADMIN_PASSWORD` | `{ username }` (no `accountId`) | Cannot change password or profile via DB-backed account settings |

---

## 2. Authentication Flows

### A. Username & Password Login (`/login`, `POST /api/admin/session`)
1. `verifyAdmin(username, password)` checks `admin_accounts` first (`scrypt` with 16-byte salt, `N=32768, r=8, p=3`, 64-byte key, compared via `timingSafeEqual`).
2. If no DB account matches, falls back to env credentials (`AESLUX_ADMIN_USER` / `AESLUX_ADMIN_PASSWORD`). Default `demoAdmin` is disabled (`false`).
3. Failed attempts are rate-limited via `checkRateLimit` (`src/lib/rate-limit.ts`) returning `429` on `/api/admin/session` and `/login` when exhausted; successful login clears the rate-limit key and sets `session.set("adminWelcome", true)` (consumed once on `GET /admin*` in `src/middleware.ts`).
4. On success, session is regenerated/populated with `{ username, accountId? }`.

### B. One-Time Invite Registration (`/daftar`)
1. Enabled only when `AESLUX_ADMIN_INVITE` is set and its SHA-256 hex digest is not yet present in `admin_accounts.invite_hash` (`canRegisterAdmin()`).
2. Validates `username` (`[A-Za-z0-9._-]{3,40}`), `email` (<=254 chars), `password` (12–240 chars), and `invite` via `timingSafeEqual(digest(invite), digest(registrationCode))`.
3. Blocks registering a `reservedUsername` when `AESLUX_ADMIN_PASSWORD` is active, and applies `checkRateLimit` on failed registration attempts.

### C. Google OIDC Login (`/auth/google`, `/auth/google/callback`)
1. Active when `AESLUX_SITE_URL`, `AESLUX_GOOGLE_CLIENT_ID`, and `AESLUX_GOOGLE_CLIENT_SECRET` are configured (`googleClient(site)`).
2. `/auth/google` generates PKCE (`S256` `codeVerifier`/`codeChallenge`), `state` (32 random bytes), `nonce` (32 random bytes), and stores `googleLogin` in session with a 10-minute expiry.
3. `/auth/google/callback` validates `state`, `expiresAt`, exchanges `code` with `codeVerifier`, verifies ID token signature/audience via `OAuth2Client.verifyIdToken`, checks `nonce` and `email_verified === true`.
4. `linkGoogleAdmin()` matches existing `google_sub` or binds `google_sub` to an existing `admin_accounts.email` only when `email.endsWith("@gmail.com") || Boolean(profile.hd)` (Google-owned/Workspace domain).
5. Calls `session.regenerate()` and sets `session.set("admin", admin)` and `session.set("adminWelcome", true)`.

---

## 3. Session & Cookie Lifecycle

- **TTL:** `adminSessionTtlSeconds = 8 * 60 * 60` (8 hours) in `src/lib/session-config.ts`, applied in `astro.config.mjs`.
- **Storage Driver:** Custom MariaDB session driver (`src/lib/mariadb-session.ts`) backed by the `sessions` table in MariaDB; `cookie.secure` defaults to `site.protocol === "https:"`, or `process.env.NODE_ENV === "production"` when `AESLUX_SITE_URL` is unset.
- **Logout:** `/logout` clears the active session.

---

## 4. Credential Lifecycle

- **Password Policy:** 12–240 characters (`minAdminPasswordLength = 12`, `maxAdminPasswordLength = 240`).
- **Password Change (`changeAdminPassword`):** Requires `accountId` (registered DB account), verifies current password with `timingSafeEqual`, rejects identical new password, and performs optimistic concurrency update (`WHERE invite_hash = ? AND password_hash = ?`).
- **Profile / Email Change (`updateAdminProfile`):** Re-verifies password; if `email` changes, clears `google_sub = NULL` so the old Google account cannot remain linked to the new email.
- **Adding Additional Admins (`addAdmin`):** Authenticated admin can create another registered admin in `/admin/pengaturan/admin-baru` after re-entering their own current password (`randomBytes(32)` unique `accountId`).
