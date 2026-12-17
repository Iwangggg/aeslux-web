# Database Plan — Aesluxindo (AESLUX-Web)

> **Status:** `CURRENT` — Evidenced directly from `src/lib/catalog-database.ts`, `src/lib/database.ts`, `src/cloudflare/worker.ts`, `src/cloudflare/session.ts`, and `src/cloudflare/account-email.ts`.
> **Purpose:** Database topology, schema, relationships, triggers, indexes, migrations, and seed data.

## 1. Database Topology

| Connection / Target | DB Engine | Location / Binding | Purpose |
| --- | --- | --- | --- |
| **Node.js Primary** | SQLite (`node:sqlite` `DatabaseSync`, WAL mode) | `AESLUX_DATA_DIR/aeslux.sqlite` (default `.aeslux/aeslux.sqlite`) | Single-instance persistent store for catalog, orders, stock, reviews, settings, and admin accounts |
| **Node.js Demo** *(optional)* | SQLite (`:memory:`, `max_page_count=4096`) | Per-session `AsyncLocalStorage` (`maxDemoSessions=24`, 8h idle TTL) | Ephemeral isolated store when `AESLUX_PUBLIC_ADMIN_DEMO=1` |
| **Cloudflare Primary** | Cloudflare Durable Object `SqlStorage` | `CATALOG` DO (`env.CATALOG.getByName("aeslux-catalog")`) | Authoritative single-writer SQLite store in Cloudflare deployment, including `sessions` and `account_email_outbox` |

---

## 2. Table Schemas

### Core Catalog, Settings & Media (`src/lib/catalog-database.ts`)

- **`settings`**: `key TEXT PRIMARY KEY, value TEXT NOT NULL` (stores `catalog_initialized`, `contact`, etc.).
- **`hero_photo_chunks`**: `part INTEGER PRIMARY KEY, mime TEXT NOT NULL, bytes BLOB NOT NULL`.
- **`products`**:
  - `position INTEGER PRIMARY KEY`, `id TEXT COLLATE NOCASE UNIQUE NOT NULL`, `name TEXT NOT NULL`, `category TEXT NOT NULL`, `price TEXT NOT NULL`, `stock INTEGER NOT NULL CHECK (stock BETWEEN 0 AND maxStock)`, `min_stock INTEGER NOT NULL DEFAULT defaultMinStock CHECK (min_stock BETWEEN 0 AND maxStock)`, `description TEXT NOT NULL`, `image_url TEXT NOT NULL DEFAULT ''`, `image_bytes BLOB`, `image_type TEXT`, `revision INTEGER NOT NULL DEFAULT 1`.
- **`featured_products`**: `slot INTEGER PRIMARY KEY CHECK (slot BETWEEN 1 AND 3)`, `product_position INTEGER NOT NULL UNIQUE REFERENCES products(position) ON DELETE CASCADE`.
- **`feedback`**: `id INTEGER PRIMARY KEY`, `name TEXT NOT NULL`, `company TEXT NOT NULL`, `message TEXT NOT NULL`, `rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5)`, `date TEXT NOT NULL`, `UNIQUE (name, company, message, rating, date)`.

### Admin Identity & Avatars (`src/lib/catalog-database.ts`)

- **`admin_accounts`**: `username TEXT NOT NULL PRIMARY KEY COLLATE NOCASE`, `password_hash TEXT NOT NULL`, `invite_hash TEXT NOT NULL UNIQUE`, `email TEXT COLLATE NOCASE`, `google_sub TEXT`.
- **`admin_avatars`**: `account_id TEXT NOT NULL PRIMARY KEY REFERENCES admin_accounts(invite_hash) ON DELETE CASCADE`, `mime TEXT NOT NULL`, `bytes BLOB NOT NULL`.

### Orders, Reservations, Proofs & Stock Audit (`src/lib/catalog-database.ts`)

- **`orders`**: `id TEXT PRIMARY KEY`, `reference TEXT NOT NULL`, `channel TEXT NOT NULL`, `status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'shipped', 'cancelled'))`, `created_at TEXT NOT NULL`, `paid_at TEXT`, `shipped_at TEXT`, `cancelled_at TEXT`, `tracking TEXT NOT NULL DEFAULT ''`.
- **`order_fulfillment`**: `order_id TEXT PRIMARY KEY REFERENCES orders(id)`, `method TEXT NOT NULL CHECK (method IN ('shipping', 'pickup'))`.
- **`order_items`**: `order_id TEXT NOT NULL REFERENCES orders(id)`, `product_position INTEGER NOT NULL`, `product_code TEXT NOT NULL`, `product_name TEXT NOT NULL`, `quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND maxStock)`, `PRIMARY KEY (order_id, product_position)`.
- **`order_reservations`**: `order_id TEXT PRIMARY KEY REFERENCES orders(id)`, `until_ms INTEGER NOT NULL`, `client_key TEXT NOT NULL`.
- **`order_deliveries`**: `order_id TEXT PRIMARY KEY REFERENCES orders(id)`, `received_at TEXT NOT NULL`.
- **`order_proofs`**: `order_id TEXT PRIMARY KEY REFERENCES orders(id)`, `bytes BLOB NOT NULL`, `mime TEXT NOT NULL`, `saved_at TEXT NOT NULL`.
- **`stock_movements`**: `id INTEGER PRIMARY KEY`, `product_code TEXT NOT NULL`, `product_name TEXT NOT NULL`, `previous_stock INTEGER NOT NULL`, `new_stock INTEGER NOT NULL`, `happened_at TEXT NOT NULL`.

### Cloudflare-Specific Tables (`src/cloudflare/session.ts`, `src/cloudflare/account-email.ts`)

- **`sessions`**: `id TEXT PRIMARY KEY, data TEXT NOT NULL, expires INTEGER NOT NULL`.
- **`account_email_outbox`**: `id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16))))`, `kind TEXT NOT NULL`, `recipient TEXT NOT NULL`, `username TEXT NOT NULL`, `attempts INTEGER NOT NULL DEFAULT 0`, `next_attempt INTEGER NOT NULL DEFAULT 0`.

---

## 3. Relationships & Triggers Summary

| Table / Trigger | Relation / Behavior | Target / Constraint |
| --- | --- | --- |
| `featured_products.product_position` | `REFERENCES products(position) ON DELETE CASCADE` | Maps up to 3 featured slots |
| `admin_avatars.account_id` | `REFERENCES admin_accounts(invite_hash) ON DELETE CASCADE` | 1:1 avatar binary per registered admin |
| `order_fulfillment`, `order_items`, `order_reservations`, `order_deliveries`, `order_proofs` | `REFERENCES orders(id)` | 1:1 or 1:N order sub-records |
| `protect_orders_in_transit` / `protect_paid_orders` | `BEFORE DELETE ON products` | Aborts (`active_order_product`) if product is in an undelivered `shipped` or `paid` order |
| `capture_stock_movement` | `AFTER UPDATE OF stock ON products` | Automatically inserts audit row into `stock_movements` |
| `protect_reserved_stock` | `BEFORE UPDATE OF stock ON products` | Aborts (`reserved_stock`) if new stock drops below active `pending` reservations |
| `alert_account_registered` / `alert_account_password` / `alert_account_profile` | `AFTER INSERT/UPDATE ON admin_accounts` (CF only) | Enqueues transactional notification rows into `account_email_outbox` |

---

## 4. Indexing Strategy

| Table | Index | Columns | Type | Reason |
| --- | --- | --- | --- | --- |
| `orders` | `orders_by_status` | `(status, created_at DESC, id DESC)` | B-Tree | Fast paginated order listing by status |
| `order_items` | `order_items_by_product` | `(product_position)` | B-Tree | Fast lookup for active order protection & product usage |
| `order_reservations` | `order_reservations_by_client` | `(client_key, until_ms)` | B-Tree | Fast reservation lookup per client and expiry |
| `admin_accounts` | `admin_email` | `(email)` | `UNIQUE` | Enforces unique email per admin (`COLLATE NOCASE`) |
| `admin_accounts` | `admin_google_sub` | `(google_sub)` | `UNIQUE` | Enforces 1:1 Google OAuth subject binding |
| `sessions` *(CF)* | `session_expiration` | `(expires)` | B-Tree | Efficient expired session cleanup |

---

## 5. Migration Plan

- **Schema Initialization:** `createTables(db)` and `createAccountIndexes(db)` execute idempotently (`CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS`) on Node.js startup (`src/lib/database.ts`) and inside `Catalog` Durable Object constructor (`src/cloudflare/worker.ts`).
- **Node.js Inline Column Migrations (`src/lib/database.ts`):** Checks `PRAGMA table_info(...)` inside `BEGIN IMMEDIATE` and applies `ALTER TABLE` for `products.min_stock`, `admin_accounts.email`, and `admin_accounts.google_sub` on legacy databases.
- **Cloudflare Durable Object Migrations (`wrangler.jsonc`):** `v1` declares `new_sqlite_classes: ["Catalog"]`; `createAccountEmailOutbox` drops legacy stock-email triggers before creating `account_email_outbox` triggers.

---

## 6. Seed Data

- **Default Catalog (`seedCatalog` in `src/lib/catalog-database.ts`):** If `settings.key = 'catalog_initialized'` is absent, inserts `defaultProducts` from `src/data/default-products.ts` (in reverse order so `position` preserves display order) and sets `catalog_initialized = '1'`.
- **Cloudflare Bootstrap (`src/cloudflare/worker.ts`):** If `AESLUX_CATALOG_BOOTSTRAP` env JSON is provided on an uninitialized DO, seeds `products` and `settings.contact` from it instead of `defaultProducts`.
