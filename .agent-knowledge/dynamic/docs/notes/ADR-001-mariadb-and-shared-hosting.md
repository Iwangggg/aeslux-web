# ADR-001: Migrate Database from SQLite/Cloudflare DO to MariaDB for Shared Hosting

**Status:** `ACCEPTED`  
**Date:** `2026-12-17`  
**Decision Owners:** Repository Owner / Implementation Team  
**Addressed Concerns:** Deployment Portability, Relational Integrity, Session Persistence  
**Affected Views:** `Functional`, `Information`, `Deployment`  
**Supersedes:** `None`  
**Superseded By:** `None`

---

## Context

`AESLUX-Web` originally targeted Cloudflare Workers Durable Objects (`SqlStorage`) and embedded Node.js `node:sqlite`, with an optional `AESLUX_PUBLIC_ADMIN_DEMO=1` ephemeral `:memory:` demo mode. The deployment target has moved to Node.js shared hosting (`aesluxindo.my.id` on Jagoan Hosting) with MariaDB as the sole database.

## Decision

1. Replace `node:sqlite` and Cloudflare Durable Object storage with **MariaDB** via `mysql2/promise` connection pooling (`src/lib/database.ts`, `src/lib/catalog-database.ts`).
2. Store Astro server sessions in MariaDB (`sessions` table via `src/lib/mariadb-session.ts`).
3. Migrate all existing SQLite tables, triggers (`SIGNAL SQLSTATE '45000'`), indexes, and records to MariaDB (`scripts/migrate-sqlite-to-mariadb.mjs`) with row-count validation, then remove SQLite, Demo Mode (`AESLUX_PUBLIC_ADMIN_DEMO`), and Cloudflare Worker/Wrangler artifacts.

## Considered Options

| Option | Summary | Decision |
| --- | --- | --- |
| Keep SQLite + `@astrojs/node` | Single-file DB on shared hosting | Rejected: user standardized on MariaDB |
| `mariadb` npm driver | Official MariaDB Node driver | Rejected: user selected `mysql2` (`mysql2/promise`) |
| `mysql2/promise` + InnoDB schema | Async pool, parameterized queries, `SIGNAL` triggers | **Selected** |

## Consequences

### Positive

- Single authoritative MariaDB database (`DB_NAME`) for catalog, orders, stock movements, admin accounts, proofs, and sessions.
- Eliminates dual-adapter divergence (`src/cloudflare/` vs. `src/lib/`) and Demo Mode complexity.

### Negative or Trade-offs

- All database queries and callers across `src/lib/` and `src/pages/` are now `async/await`.
- Requires a running MariaDB instance configured via `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME`.

### Follow-up

- Deploy `dist/` to Jagoan Hosting with `AESLUX_SITE_URL=https://aesluxindo.my.id` and MariaDB credentials configured in the hosting environment.

## References

- [1-mariadb-and-webp-upload.md](file:///home/ughway/Debiancode/Notmyprojects/AESLUX-Web/.agent-knowledge/dynamic/workflows/1-mariadb-and-webp-upload.md)
- [DATABASE.md](file:///home/ughway/Debiancode/Notmyprojects/AESLUX-Web/.agent-knowledge/dynamic/docs/dev/sdd/DATABASE.md)
- [TECHNOLOGYSTACK.md](file:///home/ughway/Debiancode/Notmyprojects/AESLUX-Web/.agent-knowledge/dynamic/docs/dev/sdd/TECHNOLOGYSTACK.md)
