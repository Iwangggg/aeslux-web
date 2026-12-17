import { defaultProducts } from "../data/default-products";
import { defaultMinStock, maxStock } from "./stock";

type Binding = string | number | null | Uint8Array;
type Row = Record<string, unknown>;

export interface CatalogDatabase {
  exec(sql: string): void;
  prepare(sql: string): {
    all(...args: Binding[]): Row[];
    get(...args: Binding[]): Row | undefined;
    run(...args: Binding[]): { changes: number | bigint };
  };
}

export function createTables(db: CatalogDatabase) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS hero_photo_chunks (
      part INTEGER PRIMARY KEY,
      mime TEXT NOT NULL,
      bytes BLOB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS admin_accounts (
      username TEXT NOT NULL PRIMARY KEY COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      invite_hash TEXT NOT NULL UNIQUE,
      email TEXT COLLATE NOCASE,
      google_sub TEXT
    );
    CREATE TABLE IF NOT EXISTS admin_avatars (
      account_id TEXT NOT NULL PRIMARY KEY REFERENCES admin_accounts(invite_hash) ON DELETE CASCADE,
      mime TEXT NOT NULL,
      bytes BLOB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS products (
      position INTEGER PRIMARY KEY,
      id TEXT COLLATE NOCASE UNIQUE NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price TEXT NOT NULL,
      stock INTEGER NOT NULL CHECK (stock BETWEEN 0 AND ${maxStock}),
      min_stock INTEGER NOT NULL DEFAULT ${defaultMinStock} CHECK (min_stock BETWEEN 0 AND ${maxStock}),
      description TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      image_bytes BLOB,
      image_type TEXT,
      revision INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS featured_products (
      slot INTEGER PRIMARY KEY CHECK (slot BETWEEN 1 AND 3),
      product_position INTEGER NOT NULL UNIQUE REFERENCES products(position) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      company TEXT NOT NULL,
      message TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      date TEXT NOT NULL,
      UNIQUE (name, company, message, rating, date)
    );
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      reference TEXT NOT NULL,
      channel TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'shipped', 'cancelled')),
      created_at TEXT NOT NULL,
      paid_at TEXT,
      shipped_at TEXT,
      cancelled_at TEXT,
      tracking TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS order_fulfillment (
      order_id TEXT PRIMARY KEY REFERENCES orders(id),
      method TEXT NOT NULL CHECK (method IN ('shipping', 'pickup'))
    );
    CREATE TABLE IF NOT EXISTS order_items (
      order_id TEXT NOT NULL REFERENCES orders(id),
      product_position INTEGER NOT NULL,
      product_code TEXT NOT NULL,
      product_name TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND ${maxStock}),
      PRIMARY KEY (order_id, product_position)
    );
    CREATE INDEX IF NOT EXISTS orders_by_status ON orders(status, created_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS order_items_by_product ON order_items(product_position);
    CREATE TABLE IF NOT EXISTS order_reservations (
      order_id TEXT PRIMARY KEY REFERENCES orders(id), until_ms INTEGER NOT NULL, client_key TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS order_reservations_by_client ON order_reservations(client_key, until_ms);
    CREATE TABLE IF NOT EXISTS order_deliveries (
      order_id TEXT PRIMARY KEY REFERENCES orders(id), received_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS order_proofs (
      order_id TEXT PRIMARY KEY REFERENCES orders(id), bytes BLOB NOT NULL, mime TEXT NOT NULL, saved_at TEXT NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS protect_orders_in_transit
      BEFORE DELETE ON products
      WHEN EXISTS (
        SELECT 1 FROM order_items i JOIN orders o ON o.id = i.order_id
        LEFT JOIN order_deliveries d ON d.order_id = o.id
        WHERE i.product_position = OLD.position AND o.status = 'shipped' AND d.order_id IS NULL
      )
    BEGIN
      SELECT RAISE(ABORT, 'active_order_product');
    END;
    CREATE TRIGGER IF NOT EXISTS protect_paid_orders
      BEFORE DELETE ON products
      WHEN EXISTS (
        SELECT 1 FROM order_items i JOIN orders o ON o.id = i.order_id
        LEFT JOIN order_deliveries d ON d.order_id = o.id
        WHERE i.product_position = OLD.position AND o.status = 'paid' AND d.order_id IS NULL
      )
    BEGIN
      SELECT RAISE(ABORT, 'active_order_product');
    END;
    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY, product_code TEXT NOT NULL, product_name TEXT NOT NULL,
      previous_stock INTEGER NOT NULL, new_stock INTEGER NOT NULL, happened_at TEXT NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS capture_stock_movement
      AFTER UPDATE OF stock ON products WHEN OLD.stock <> NEW.stock
    BEGIN
      INSERT INTO stock_movements(product_code, product_name, previous_stock, new_stock, happened_at)
      VALUES (NEW.id, NEW.name, OLD.stock, NEW.stock, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
    END;
    CREATE TRIGGER IF NOT EXISTS protect_reserved_stock
      BEFORE UPDATE OF stock ON products WHEN NEW.stock < (${reservedStockSql("OLD.position", "unixepoch() * 1000")})
    BEGIN
      SELECT RAISE(ABORT, 'reserved_stock');
    END;
  `);
}

export function reservedStockSql(position: string, now: string) {
  return `SELECT COALESCE(SUM(i.quantity), 0) FROM order_items i
    JOIN order_reservations r ON r.order_id = i.order_id JOIN orders o ON o.id = i.order_id
    WHERE i.product_position = ${position} AND o.status = 'pending' AND r.until_ms > ${now}`;
}

export function seedCatalog(db: CatalogDatabase) {
  if (db.prepare("SELECT 1 FROM settings WHERE key = 'catalog_initialized'").get()) return;
  const insert = db.prepare("INSERT INTO products (id, name, category, price, stock, description, image_url) VALUES (?, ?, ?, ?, ?, ?, ?)");
  for (const product of [...defaultProducts].reverse()) {
    insert.run(product.id, product.name, product.category, product.price, product.stock, product.description, product.image);
  }
  db.prepare("INSERT INTO settings VALUES ('catalog_initialized', '1')").run();
}

export function createAccountIndexes(db: CatalogDatabase) {
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS admin_email ON admin_accounts(email);
    CREATE UNIQUE INDEX IF NOT EXISTS admin_google_sub ON admin_accounts(google_sub);
  `);
}
