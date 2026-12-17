
# Security Audit Report — Aesluxindo (`AESLUX-Web`)

**Date:** 2026-12-17  
**Branch:** `feature/mariadb-webp-upload`  
**Scope:** Pre-launch application security audit per `.agent-knowledge/static/commands/SECURITY-AUDIT.md` (read-only; no source code modified).

---

## Findings Ranked by Severity

### High

#### 1. Missing Rate Limiting / Brute-Force Protection on Admin Login & Registration
- **Severity:** High
- **Location:**
  - `src/pages/login.astro` (lines 28–43)
  - `src/pages/api/admin/session.ts` (lines 10–21)
  - `src/pages/daftar.astro` (lines 16–30)
- **Exploit Scenario:** An attacker can automate high-volume credential-stuffing or password/invite-code brute-force requests against `POST /api/admin/session`, `POST /login`, or `POST /daftar`. Even with `scrypt`, concurrent requests exhaust Node.js/MariaDB resources and allow unlimited login attempts without lockout or `429` throttling.
- **Exact Code Fix:** Add a rate limiter helper (e.g., `src/lib/rate-limit.ts`) and enforce it on `POST` attempts:

```ts
// src/lib/rate-limit.ts
const attempts = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, max = 10, windowMs = 15 * 60_000): boolean {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= max) return false;
  entry.count += 1;
  return true;
}
```

```ts
// In src/pages/api/admin/session.ts (inside POST)
import { checkRateLimit } from "../../../lib/rate-limit";

export const POST: APIRoute = async ({ request, session, clientAddress }) => {
  const form = await request.formData();
  const username = String(form.get("username") ?? "").trim();
  if (!checkRateLimit(`login:${clientAddress}:${username.toLowerCase()}`)) {
    return Response.json(
      { error: "Terlalu banyak percobaan masuk. Coba lagi dalam 15 menit." },
      { status: 429, headers: { ...headers, "Retry-After": "900" } },
    );
  }
  // ...existing verifyAdmin logic
};
```

#### 2. Known-Vulnerable Dependencies (`unzipper`, `glob`, `css-what`, `uuid`)
- **Severity:** High
- **Location:** `package.json`, `package-lock.json` (`npm audit --omit=dev`)
- **Exploit Scenario:** `npm audit --omit=dev` reports 13 advisories (2 High, 11 Moderate), notably `unzipper <=0.12.4` (High: Zip Slip Arbitrary File Write) and `glob <=14.0.5` / `uuid <11.1.1` (transitive via `exceljs@4.4.0`), plus `css-what 2.0.0–8.0.0` (transitive via `astro` → `svgo` → `css-select`). While `exceljs` is currently only used for `.xlsx` generation (not parsing untrusted uploads), these packages remain in the production dependency tree.
- **Exact Code Fix:** Avoid `npm audit fix --force` (which downgrades `astro` and `exceljs` to breaking older versions). Instead, pin patched transitive versions where compatible or isolate/replace `exceljs` if untrusted `.xlsx` files are ever parsed; run `npm audit --omit=dev` in CI to monitor upstream patches.

---

### Medium

#### 3. Missing Global Security Headers (Clickjacking, MIME Sniffing, Referrer Policy, HSTS)
- **Severity:** Medium
- **Location:** `src/middleware.ts` (lines 22–30)
- **Exploit Scenario:** `X-Content-Type-Options: nosniff` and `Content-Security-Policy` are only applied to binary photo/proof endpoints, not HTML pages or JSON APIs. An attacker can embed `/login` or `/admin/*` inside a malicious `<iframe>` to perform clickjacking attacks against a signed-in administrator.
- **Exact Code Fix:**

```ts
// In src/middleware.ts before `return response;`
response.headers.set("X-Content-Type-Options", "nosniff");
response.headers.set("X-Frame-Options", "DENY");
response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
response.headers.set("Content-Security-Policy", "frame-ancestors 'none'");
if (url.protocol === "https:") {
  response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
}
```

#### 4. Missing Rate Limiting & Origin Validation on Public Review Endpoint (`POST /api/feedback`)
- **Severity:** Medium
- **Location:** `src/pages/api/feedback.ts` (lines 10–19)
- **Exploit Scenario:** Unlike `POST /api/order-request`, public review submission (`POST /api/feedback` without `originalDate`) has no `Origin` check and no rate limiting. An attacker can flood the `feedback` table with spam reviews or trigger cross-site form submissions.
- **Exact Code Fix:**

```ts
// In src/pages/api/feedback.ts (inside POST)
export const POST: APIRoute = async ({ request, session, url, clientAddress }) => {
  if (request.headers.get("origin") !== url.origin) {
    return Response.json({ error: "Permintaan tidak valid." }, { status: 403 });
  }
  if (!checkRateLimit(`feedback:${clientAddress}`, 5, 10 * 60_000)) {
    return Response.json({ error: "Terlalu banyak kiriman ulasan. Coba lagi nanti." }, { status: 429 });
  }
  // ...existing logic
};
```

#### 5. Session Cookie `secure` Flag Depends on Build-Time `AESLUX_SITE_URL`
- **Severity:** Medium
- **Location:** `astro.config.mjs` (lines 7, 23)
- **Exploit Scenario:** `cookie: { secure: site?.protocol === "https:" }` is evaluated using `process.env.AESLUX_SITE_URL` at build/startup time. If `AESLUX_SITE_URL` is omitted or uses `http://` when building for `aesluxindo.my.id`, session cookies are issued without the `Secure` attribute, exposing `astro-session` to interception over plain HTTP.
- **Exact Code Fix:** Default `secure` to `true` in production (`NODE_ENV === "production"`):

```js
// In astro.config.mjs
  session: {
    driver: { entrypoint: projectFile("./src/lib/mariadb-session.ts") },
    ttl: adminSessionTtlSeconds,
    cookie: {
      secure: site ? site.protocol === "https:" : process.env.NODE_ENV === "production",
    },
  },
```

---

### Low

#### 6. `products.imageUrl` Permits Plain `http:` URLs
- **Severity:** Low
- **Location:** `src/lib/products.ts` (line 105)
- **Exploit Scenario:** `getImage()` accepts both `http:` and `https:` for external `imageUrl`, whereas `landing.ts` enforces `https:`. An `http:` URL on an HTTPS storefront causes mixed-content warnings and leaks visitor IP/requests over unencrypted HTTP.
- **Exact Code Fix:**

```ts
// In src/lib/products.ts (line 105)
if (parsed.protocol !== "https:" || parsed.username || parsed.password || url.length > 2000) throw new Error();
```

#### 7. `demoAdmin` Default Credentials (`admin` / `admin`) Active in `DEV` Mode When Env Vars Are Unset
- **Severity:** Low
- **Location:** `src/lib/admin-auth.ts` (lines 5, 130)
- **Exploit Scenario:** If the server is ever launched via `astro dev` on a network-accessible host without `AESLUX_ADMIN_PASSWORD` or `AESLUX_ADMIN_INVITE`, `demoAdmin` allows login with `admin` / `admin`.
- **Exact Code Fix:** Require explicit opt-in or remove default `admin`/`admin` fallback in `src/lib/admin-auth.ts`:

```ts
export const demoAdmin = false;
```

---

## Clean Categories (Verified)

- **SQL Injection:** Clean. All database queries in `src/lib/` and `src/lib/mariadb-session.ts` use `mysql2/promise` parameterized `?` placeholders; no user input is interpolated into SQL strings.
- **XSS & Command Injection:** Clean. No `eval()`, `new Function()`, or `child_process` sinks exist in `src/`. All `innerHTML` rendering (`src/lib/product-card.ts`, `src/pages/admin/barang.astro`, `src/pages/admin/stok.astro`) escapes dynamic values with `escapeHtml`/`esc` and `encodeURIComponent`.
- **Hardcoded Secrets & Client-Side Exposure:** Clean. No hardcoded credentials, API keys, or `PUBLIC_*` secrets exist in `src/` or client scripts; `.env` is excluded in `.gitignore`.
- **Authorization Gaps & IDOR:** Clean. `/admin/*` is gated in `src/middleware.ts`, `/api/admin/*` and `/api/contact` enforce `session?.get("admin")`, DB profile/password changes verify `accountId` ownership (`403` otherwise), and `/admin/pesanan/bukti` validates UUIDs and serves files with `Content-Security-Policy: default-src 'none'; sandbox` and `Cross-Origin-Resource-Policy: same-origin`.
- **Sensitive Data in Logs / Error Responses:** Clean. Endpoints catch internal errors and return sanitized Indonesian messages to clients without stack traces or credentials.

```