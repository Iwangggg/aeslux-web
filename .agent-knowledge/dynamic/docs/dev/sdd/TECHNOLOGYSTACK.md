# Technology Stack — Aesluxindo (AESLUX-Web)

> **Status:** `CURRENT` — Updated after MariaDB migration and Cloudflare/SQLite removal (`2026-12-17`).
> **Purpose:** Canonical list of technologies, versions, and their roles in the system.

| Layer | Technology | Version | Role |
| --- | --- | --- | --- |
| **Runtime** | Node.js | `>=22.23.4` (`package.json` `engines.node`) | Server runtime on Jagoan Hosting (`https://aesluxindo.my.id`) |
| **Web Framework** | Astro (`astro`) | `7.4.7` (`^7.4.7` in `package.json`) | SSR page routing, API endpoints, middleware, and session management |
| **Adapter** | `@astrojs/node` | `11.1.15` | Standalone Node.js HTTP server adapter (`dist/server/entry.mjs`) |
| **Database** | MariaDB (`mysql2/promise`) | `mysql2` (`package.json`), tested on MariaDB `11.8.6` | Sole relational database for catalog, orders, stock, accounts, proofs, and sessions |
| **Session Store** | Custom MariaDB `SessionDriver` | `src/lib/mariadb-session.ts` | Persistent session storage in `sessions` table (8-hour TTL) |
| **Authentication** | `google-auth-library` + `node:crypto` (`scrypt`) | `11.3.4` (`^11.3.4`) | Google OIDC PKCE verification and local `scrypt` password hashing |
| **Document Export** | `pdf-lib` + `@pdf-lib/fontkit` + `exceljs` | `1.17.1` / `1.1.1` / `4.4.0` | Server-side PDF (with `DejaVuSans.ttf`) and `.xlsx` store recap generation |
| **Client Image Processing** | HTML5 `<canvas>` (`toBlob("image/webp", 0.8)`) | Browser native (`src/lib/webp-upload.ts`, `src/lib/photo-editor.ts`) | Automatic client-side WebP conversion before upload |
| **Language / Types** | TypeScript (`astro/tsconfigs/strict`) | `tsconfig.json` | Strict static typing across `src/` |
