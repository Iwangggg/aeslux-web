# Database Plan — Aesluxindo (AESLUX-Web)

> **Status:** `CURRENT` — Evidenced directly from `src/lib/catalog-database.ts`, `src/lib/database.ts`, `src/lib/mariadb-session.ts`, and `scripts/migrate-sqlite-to-mariadb.mjs`.
> **Purpose:** Database topology, schema, relationships, triggers, indexes, migrations, and seed data.

## 1. Database Topology

| Connection / Target | DB Engine | Location / Binding | Purpose |
| --- | --- | --- | --- |
| **MariaDB Primary** | MariaDB (`mysql2/promise` pool, `utf8mb4`) | `DB_HOST` / `DB_PORT` / `DB_NAME` (`aesluxin_dbprod` in production, `aesluxindodb` locally) | Centralized persistent store for catalog, orders, stock, reviews, settings, admin accounts, and `sessions` |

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

### Session Storage Table (`src/lib/mariadb-session.ts`)

- **`sessions`**: `id VARCHAR(255) PRIMARY KEY, data LONGTEXT NOT NULL, expires BIGINT NOT NULL`.

---

## 3. Relationships & Triggers Summary

| Table / Trigger | Relation / Behavior | Target / Constraint |
| --- | --- | --- |
| `featured_products.product_position` | `REFERENCES products(position) ON DELETE CASCADE` | Maps up to 3 featured slots |
| `admin_avatars.account_id` | `REFERENCES admin_accounts(invite_hash) ON DELETE CASCADE` | 1:1 avatar binary per registered admin |
| `order_fulfillment`, `order_items`, `order_reservations`, `order_deliveries`, `order_proofs` | `REFERENCES orders(id)` | 1:1 or 1:N order sub-records |
| `protect_orders_in_transit` / `protect_paid_orders` | `BEFORE DELETE ON products` | Aborts (`active_order_product`) if product is in an undelivered `shipped` or `paid` order |
| `capture_stock_movement` | `AFTER UPDATE OF stock ON products` | Automatically inserts audit row into `stock_movements` |
| `protect_reserved_stock` | `BEFORE UPDATE ON products` | Aborts (`reserved_stock`) if new stock drops below active `pending` reservations |

---

## 4. Indexing Strategy

| Table | Index | Columns | Type | Reason |
| --- | --- | --- | --- | --- |
| `orders` | `orders_by_status` | `(status, created_at DESC, id DESC)` | B-Tree | Fast paginated order listing by status |
| `order_items` | `order_items_by_product` | `(product_position)` | B-Tree | Fast lookup for active order protection & product usage |
| `order_reservations` | `order_reservations_by_client` | `(client_key, until_ms)` | B-Tree | Fast reservation lookup per client and expiry |
| `admin_accounts` | `admin_email` | `(email)` | `UNIQUE` | Enforces unique email per admin (`utf8mb4_unicode_ci`) |
| `admin_accounts` | `admin_google_sub` | `(google_sub)` | `UNIQUE` | Enforces 1:1 Google OAuth subject binding |
| `sessions` | `session_expiration` | `(expires)` | B-Tree | Efficient expired session cleanup (`src/lib/mariadb-session.ts`) |

---

## 5. Migration Plan

- **Schema Initialization:** `createTables(db)` and `createAccountIndexes(db)` execute idempotently (`CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS`) on Node.js startup (`src/lib/database.ts`), while `src/lib/mariadb-session.ts` initializes the `sessions` table and `session_expiration` index.
- **SQLite → MariaDB Data Migration:** `scripts/migrate-sqlite-to-mariadb.mjs` migrated all 14 application tables and records from legacy SQLite to MariaDB with row-count validation.

---

## 6. Seed Data

- **Default Catalog (`seedCatalog` in `src/lib/catalog-database.ts`):** If `settings.key = 'catalog_initialized'` is absent, inserts `defaultProducts` from `src/data/default-products.ts` (in reverse order so `position` preserves display order) and sets `catalog_initialized = '1'`.
