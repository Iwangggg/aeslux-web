import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import mysql from "mysql2/promise";

const defaultMinStock = 5;
const maxStock = 9_999_999;

function loadEnv() {
  const raw = readFileSync(resolve(".env"), "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!(key in process.env)) process.env[key] = val;
  }
}

const schemaStatements = [
  `CREATE TABLE IF NOT EXISTS settings (
    \`key\` VARCHAR(191) NOT NULL PRIMARY KEY,
    value LONGTEXT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS hero_photo_chunks (
    part INT NOT NULL PRIMARY KEY,
    mime VARCHAR(64) NOT NULL,
    bytes LONGBLOB NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS admin_accounts (
    username VARCHAR(40) NOT NULL PRIMARY KEY,
    password_hash VARCHAR(255) NOT NULL,
    invite_hash CHAR(64) NOT NULL,
    email VARCHAR(254) NULL,
    google_sub VARCHAR(255) NULL,
    UNIQUE KEY uq_admin_invite_hash (invite_hash),
    UNIQUE KEY admin_email (email),
    UNIQUE KEY admin_google_sub (google_sub)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS admin_avatars (
    account_id CHAR(64) NOT NULL PRIMARY KEY,
    mime VARCHAR(64) NOT NULL,
    bytes LONGBLOB NOT NULL,
    CONSTRAINT fk_admin_avatars_account FOREIGN KEY (account_id) REFERENCES admin_accounts(invite_hash) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS products (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS featured_products (
    slot TINYINT NOT NULL PRIMARY KEY CHECK (slot BETWEEN 1 AND 3),
    product_position BIGINT NOT NULL,
    UNIQUE KEY uq_featured_product_pos (product_position),
    CONSTRAINT fk_featured_product FOREIGN KEY (product_position) REFERENCES products(position) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS feedback (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    company VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    rating TINYINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    date VARCHAR(32) NOT NULL,
    UNIQUE KEY uq_feedback (name, company, message(255), rating, date)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS orders (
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
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS order_fulfillment (
    order_id VARCHAR(64) NOT NULL PRIMARY KEY,
    method VARCHAR(16) NOT NULL CHECK (method IN ('shipping', 'pickup')),
    CONSTRAINT fk_order_fulfillment_order FOREIGN KEY (order_id) REFERENCES orders(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS order_items (
    order_id VARCHAR(64) NOT NULL,
    product_position BIGINT NOT NULL,
    product_code VARCHAR(128) NOT NULL,
    product_name VARCHAR(255) NOT NULL,
    quantity INT NOT NULL CHECK (quantity BETWEEN 1 AND ${maxStock}),
    PRIMARY KEY (order_id, product_position),
    INDEX order_items_by_product (product_position),
    CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS order_reservations (
    order_id VARCHAR(64) NOT NULL PRIMARY KEY,
    until_ms BIGINT NOT NULL,
    client_key VARCHAR(128) NOT NULL,
    INDEX order_reservations_by_client (client_key, until_ms),
    CONSTRAINT fk_order_reservations_order FOREIGN KEY (order_id) REFERENCES orders(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS order_deliveries (
    order_id VARCHAR(64) NOT NULL PRIMARY KEY,
    received_at VARCHAR(40) NOT NULL,
    CONSTRAINT fk_order_deliveries_order FOREIGN KEY (order_id) REFERENCES orders(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS order_proofs (
    order_id VARCHAR(64) NOT NULL PRIMARY KEY,
    bytes MEDIUMBLOB NOT NULL,
    mime VARCHAR(64) NOT NULL,
    saved_at VARCHAR(40) NOT NULL,
    CONSTRAINT fk_order_proofs_order FOREIGN KEY (order_id) REFERENCES orders(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS stock_movements (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    product_code VARCHAR(128) NOT NULL,
    product_name VARCHAR(255) NOT NULL,
    previous_stock INT NOT NULL,
    new_stock INT NOT NULL,
    happened_at VARCHAR(40) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS sessions (
    id VARCHAR(191) NOT NULL PRIMARY KEY,
    data LONGTEXT NOT NULL,
    expires BIGINT NOT NULL,
    INDEX session_expiration (expires)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

const triggerStatements = [
  `DROP TRIGGER IF EXISTS protect_orders_in_transit`,
  `CREATE TRIGGER protect_orders_in_transit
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
    END`,

  `DROP TRIGGER IF EXISTS protect_paid_orders`,
  `CREATE TRIGGER protect_paid_orders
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
    END`,

  `DROP TRIGGER IF EXISTS capture_stock_movement`,
  `CREATE TRIGGER capture_stock_movement
    AFTER UPDATE ON products FOR EACH ROW
    BEGIN
      IF OLD.stock <> NEW.stock THEN
        INSERT INTO stock_movements (product_code, product_name, previous_stock, new_stock, happened_at)
        VALUES (NEW.id, NEW.name, OLD.stock, NEW.stock, DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%dT%H:%i:%s.%fZ'));
      END IF;
    END`,

  `DROP TRIGGER IF EXISTS protect_reserved_stock`,
  `CREATE TRIGGER protect_reserved_stock
    BEFORE UPDATE ON products FOR EACH ROW
    BEGIN
      IF NEW.stock < (
        SELECT COALESCE(SUM(i.quantity), 0)
        FROM order_items i
        JOIN order_reservations r ON r.order_id = i.order_id
        JOIN orders o ON o.id = i.order_id
        WHERE i.product_position = OLD.position AND o.status = 'pending' AND r.until_ms > UNIX_TIMESTAMP() * 1000
      ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'reserved_stock';
      END IF;
    END`,
];

const tablesInOrder = [
  "settings",
  "hero_photo_chunks",
  "admin_accounts",
  "admin_avatars",
  "products",
  "featured_products",
  "feedback",
  "orders",
  "order_fulfillment",
  "order_items",
  "order_reservations",
  "order_deliveries",
  "order_proofs",
  "stock_movements",
];

async function main() {
  loadEnv();
  const sqlite = new DatabaseSync(resolve(".aeslux/aeslux.sqlite"), { readOnly: true });
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  try {
    for (const stmt of schemaStatements) {
      await conn.query(stmt);
    }

    await conn.beginTransaction();
    try {
      for (const table of tablesInOrder) {
        const rows = sqlite.prepare(`SELECT * FROM "${table}"`).all();
        if (rows.length === 0) continue;

        const cols = Object.keys(rows[0]);
        const escapedCols = cols.map((c) => `\`${c}\``).join(", ");
        const placeholders = cols.map(() => "?").join(", ");
        const sql = `INSERT IGNORE INTO \`${table}\` (${escapedCols}) VALUES (${placeholders})`;

        for (const row of rows) {
          const values = cols.map((c) => {
            const v = row[c];
            return v instanceof Uint8Array ? Buffer.from(v) : v;
          });
          await conn.execute(sql, values);
        }
      }
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    }

    for (const stmt of triggerStatements) {
      await conn.query(stmt);
    }

    let mismatch = false;
    console.log("Table validation (SQLite -> MariaDB):");
    for (const table of tablesInOrder) {
      const srcCount = Number(sqlite.prepare(`SELECT COUNT(*) AS c FROM "${table}"`).get().c);
      const [dstRows] = await conn.query(`SELECT COUNT(*) AS c FROM \`${table}\``);
      const dstCount = Number(dstRows[0].c);
      const ok = srcCount === dstCount;
      if (!ok) mismatch = true;
      console.log(`  ${table}: ${srcCount} -> ${dstCount} ${ok ? "OK" : "MISMATCH"}`);
    }

    if (mismatch) {
      throw new Error("Row count validation failed between SQLite and MariaDB.");
    }
    console.log("Migration and validation succeeded.");
  } finally {
    sqlite.close();
    await conn.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
