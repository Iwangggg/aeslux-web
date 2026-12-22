import { defaultProducts } from "../data/default-products";
import { defaultMinStock, maxStock } from "./stock";

export type Binding = string | number | null | Uint8Array | Buffer;
export type Row = Record<string, unknown>;

export interface CatalogDatabase {
  query<T extends Row = Row>(sql: string, params?: Binding[]): Promise<T[]>;
  get<T extends Row = Row>(sql: string, params?: Binding[]): Promise<T | undefined>;
  exec(sql: string, params?: Binding[]): Promise<{ changes: number; insertId: number }>;
}

export const nowMsSql = "UNIX_TIMESTAMP() * 1000";

export function reservedStockSql(position: string, now: string) {
  return `SELECT COALESCE(SUM(i.quantity), 0) FROM order_items i
    JOIN order_reservations r ON r.order_id = i.order_id JOIN orders o ON o.id = i.order_id
    WHERE i.product_position = ${position} AND o.status = 'pending' AND r.until_ms > ${now}`;
}

export async function createTables(db: CatalogDatabase) {
  await db.exec(`CREATE TABLE IF NOT EXISTS settings (
    \`key\` VARCHAR(191) NOT NULL PRIMARY KEY,
    value LONGTEXT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await db.exec(`CREATE TABLE IF NOT EXISTS hero_photo_chunks (
    part INT NOT NULL PRIMARY KEY,
    mime VARCHAR(64) NOT NULL,
    bytes LONGBLOB NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await db.exec(`CREATE TABLE IF NOT EXISTS admin_accounts (
    username VARCHAR(40) NOT NULL PRIMARY KEY,
    password_hash VARCHAR(255) NOT NULL,
    invite_hash CHAR(64) NOT NULL,
    email VARCHAR(254) NULL,
    google_sub VARCHAR(255) NULL,
    UNIQUE KEY uq_admin_invite_hash (invite_hash),
    UNIQUE KEY admin_email (email),
    UNIQUE KEY admin_google_sub (google_sub)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await db.exec(`CREATE TABLE IF NOT EXISTS admin_avatars (
    account_id CHAR(64) NOT NULL PRIMARY KEY,
    mime VARCHAR(64) NOT NULL,
    bytes LONGBLOB NOT NULL,
    CONSTRAINT fk_admin_avatars_account FOREIGN KEY (account_id) REFERENCES admin_accounts(invite_hash) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await db.exec(`CREATE TABLE IF NOT EXISTS categories (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    created_at VARCHAR(40) NOT NULL DEFAULT '',
    UNIQUE KEY uq_categories_name (name)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await db.exec(`CREATE TABLE IF NOT EXISTS products (
    position BIGINT AUTO_INCREMENT PRIMARY KEY,
    id VARCHAR(128) NOT NULL,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(255) NOT NULL,
    price VARCHAR(64) NOT NULL,
    stock INT NOT NULL CHECK (stock BETWEEN 0 AND ${maxStock}),
    min_stock INT NOT NULL DEFAULT ${defaultMinStock} CHECK (min_stock BETWEEN 0 AND ${maxStock}),
    description TEXT NOT NULL,
    image_url VARCHAR(1024) NOT NULL DEFAULT '',
    image_bytes MEDIUMBLOB NULL,
    image_type VARCHAR(64) NULL,
    revision INT NOT NULL DEFAULT 1,
    UNIQUE KEY uq_products_id (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await db.exec(`CREATE TABLE IF NOT EXISTS featured_products (
    slot TINYINT NOT NULL PRIMARY KEY CHECK (slot BETWEEN 1 AND 3),
    product_position BIGINT NOT NULL,
    UNIQUE KEY uq_featured_product_pos (product_position),
    CONSTRAINT fk_featured_product FOREIGN KEY (product_position) REFERENCES products(position) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await db.exec(`CREATE TABLE IF NOT EXISTS feedback (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    company VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    rating TINYINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    date VARCHAR(32) NOT NULL,
    UNIQUE KEY uq_feedback (name, company, message(255), rating, date)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await db.exec(`CREATE TABLE IF NOT EXISTS orders (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    reference VARCHAR(255) NOT NULL,
    channel VARCHAR(64) NOT NULL,
    status VARCHAR(16) NOT NULL CHECK (status IN ('pending', 'paid', 'shipped', 'cancelled')),
    created_at VARCHAR(40) NOT NULL,
    paid_at VARCHAR(40) NULL,
    shipped_at VARCHAR(40) NULL,
    cancelled_at VARCHAR(40) NULL,
    tracking VARCHAR(255) NOT NULL DEFAULT '',
    INDEX orders_by_status (status, created_at DESC, id DESC)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await db.exec(`CREATE TABLE IF NOT EXISTS order_fulfillment (
    order_id VARCHAR(64) NOT NULL PRIMARY KEY,
    method VARCHAR(16) NOT NULL CHECK (method IN ('shipping', 'pickup')),
    CONSTRAINT fk_order_fulfillment_order FOREIGN KEY (order_id) REFERENCES orders(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await db.exec(`CREATE TABLE IF NOT EXISTS order_items (
    order_id VARCHAR(64) NOT NULL,
    product_position BIGINT NOT NULL,
    product_code VARCHAR(128) NOT NULL,
    product_name VARCHAR(255) NOT NULL,
    quantity INT NOT NULL CHECK (quantity BETWEEN 1 AND ${maxStock}),
    PRIMARY KEY (order_id, product_position),
    INDEX order_items_by_product (product_position),
    CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await db.exec(`CREATE TABLE IF NOT EXISTS order_reservations (
    order_id VARCHAR(64) NOT NULL PRIMARY KEY,
    until_ms BIGINT NOT NULL,
    client_key VARCHAR(128) NOT NULL,
    INDEX order_reservations_by_client (client_key, until_ms),
    CONSTRAINT fk_order_reservations_order FOREIGN KEY (order_id) REFERENCES orders(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await db.exec(`CREATE TABLE IF NOT EXISTS order_deliveries (
    order_id VARCHAR(64) NOT NULL PRIMARY KEY,
    received_at VARCHAR(40) NOT NULL,
    CONSTRAINT fk_order_deliveries_order FOREIGN KEY (order_id) REFERENCES orders(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await db.exec(`CREATE TABLE IF NOT EXISTS order_proofs (
    order_id VARCHAR(64) NOT NULL PRIMARY KEY,
    bytes MEDIUMBLOB NOT NULL,
    mime VARCHAR(64) NOT NULL,
    saved_at VARCHAR(40) NOT NULL,
    CONSTRAINT fk_order_proofs_order FOREIGN KEY (order_id) REFERENCES orders(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await db.exec(`CREATE TABLE IF NOT EXISTS stock_movements (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    product_code VARCHAR(128) NOT NULL,
    product_name VARCHAR(255) NOT NULL,
    previous_stock INT NOT NULL,
    new_stock INT NOT NULL,
    happened_at VARCHAR(40) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await db.exec(`CREATE TABLE IF NOT EXISTS sessions (
    id VARCHAR(191) NOT NULL PRIMARY KEY,
    data LONGTEXT NOT NULL,
    expires BIGINT NOT NULL,
    INDEX session_expiration (expires)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await db.exec(`CREATE TRIGGER IF NOT EXISTS protect_orders_in_transit
    BEFORE DELETE ON products FOR EACH ROW
    BEGIN
      IF EXISTS (
        SELECT 1 FROM order_items i
        JOIN orders o ON o.id = i.order_id
        LEFT JOIN order_deliveries d ON d.order_id = o.id
        WHERE i.product_position = OLD.position AND o.status = 'shipped' AND d.order_id IS NULL
      ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'active_order_product';
      END IF;
    END`);

  await db.exec(`CREATE TRIGGER IF NOT EXISTS protect_paid_orders
    BEFORE DELETE ON products FOR EACH ROW
    BEGIN
      IF EXISTS (
        SELECT 1 FROM order_items i
        JOIN orders o ON o.id = i.order_id
        LEFT JOIN order_deliveries d ON d.order_id = o.id
        WHERE i.product_position = OLD.position AND o.status = 'paid' AND d.order_id IS NULL
      ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'active_order_product';
      END IF;
    END`);

  await db.exec(`CREATE TRIGGER IF NOT EXISTS capture_stock_movement
    AFTER UPDATE ON products FOR EACH ROW
    BEGIN
      IF OLD.stock <> NEW.stock THEN
        INSERT INTO stock_movements (product_code, product_name, previous_stock, new_stock, happened_at)
        VALUES (NEW.id, NEW.name, OLD.stock, NEW.stock, DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%dT%H:%i:%s.%fZ'));
      END IF;
    END`);

  await db.exec(`CREATE TRIGGER IF NOT EXISTS protect_reserved_stock
    BEFORE UPDATE ON products FOR EACH ROW
    BEGIN
      IF NEW.stock < (${reservedStockSql("OLD.position", nowMsSql)}) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'reserved_stock';
      END IF;
    END`);
}

export async function seedCatalog(db: CatalogDatabase) {
  if (!(await db.get("SELECT 1 FROM settings WHERE `key` = 'catalog_initialized'"))) {
    for (const product of [...defaultProducts].reverse()) {
      await db.exec(
        "INSERT INTO products (id, name, category, price, stock, description, image_url) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [product.id, product.name, product.category, product.price, product.stock, product.description, product.image],
      );
    }
    await db.exec("INSERT INTO settings (`key`, value) VALUES ('catalog_initialized', '1')");
  }

  if (!(await db.get("SELECT 1 FROM settings WHERE `key` = 'categories_initialized'"))) {
    const now = new Date().toISOString();
    await db.exec(
      `INSERT IGNORE INTO categories (name, created_at)
       SELECT DISTINCT TRIM(category), ? FROM products WHERE TRIM(category) <> ''`,
      [now],
    );
    await db.exec("INSERT INTO settings (`key`, value) VALUES ('categories_initialized', '1')");
  }
}
