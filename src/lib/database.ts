import { AsyncLocalStorage } from "node:async_hooks";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { readFile } from "node:fs/promises";
import { createAccountIndexes, createTables, seedCatalog, type CatalogDatabase } from "./catalog-database";
import { defaultMinStock, maxStock } from "./stock";

export const dataDirectory = resolve(process.env.AESLUX_DATA_DIR || ".aeslux");
let connection: DatabaseSync | undefined;
const demoScope = new AsyncLocalStorage<DatabaseSync>();
const demoDatabases = new Map<string, { db: DatabaseSync; usedAt: number }>();
const demoIdleTime = 8 * 60 * 60 * 1000;
const maxDemoSessions = 24;

function openDatabase(path: string) {
  const db = new DatabaseSync(path);
  if (path === ":memory:") db.exec("PRAGMA max_page_count = 4096");
  db.exec("PRAGMA busy_timeout = 4000");
  db.exec("PRAGMA journal_mode = WAL");
  createTables(db);

  db.exec("BEGIN IMMEDIATE");
  try {
    const productColumns = db.prepare("PRAGMA table_info(products)").all();
    if (!productColumns.some((column) => column.name === "min_stock")) {
      db.exec(`ALTER TABLE products ADD COLUMN min_stock INTEGER NOT NULL DEFAULT ${defaultMinStock} CHECK (min_stock BETWEEN 0 AND ${maxStock})`);
    }
    const accountColumns = db.prepare("PRAGMA table_info(admin_accounts)").all();
    if (!accountColumns.some((column) => column.name === "email")) {
      db.exec("ALTER TABLE admin_accounts ADD COLUMN email TEXT COLLATE NOCASE");
    }
    if (!accountColumns.some((column) => column.name === "google_sub")) {
      db.exec("ALTER TABLE admin_accounts ADD COLUMN google_sub TEXT");
    }
    createAccountIndexes(db);
    seedCatalog(db);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    db.close();
    throw error;
  }

  return db;
}

export function database() {
  const demo = demoScope.getStore();
  if (demo) return demo;
  if (!connection) {
    mkdirSync(dataDirectory, { recursive: true, mode: 0o700 });
    connection = openDatabase(resolve(dataDirectory, "aeslux.sqlite"));
  }
  return connection;
}

export function catalogTransaction<T>(callback: (db: CatalogDatabase) => T): T {
  const db = database();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = callback(db);
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function inDemoDatabase() {
  return Boolean(demoScope.getStore());
}

export function withDemoDatabase(id: string, next: () => Promise<Response>) {
  const now = Date.now();
  let demo = demoDatabases.get(id);
  if (!demo) {
    for (const [key, entry] of demoDatabases) {
      if (now - entry.usedAt < demoIdleTime) continue;
      entry.db.close();
      demoDatabases.delete(key);
    }
    if (demoDatabases.size >= maxDemoSessions) {
      return new Response("Ruang demo sementara penuh. Silakan coba lagi nanti.", { status: 503 });
    }
    demo = { db: openDatabase(":memory:"), usedAt: now };
    demoDatabases.set(id, demo);
  }
  demo.usedAt = now;
  return demoScope.run(demo.db, next);
}

export function getSetting(key: string) {
  return database().prepare("SELECT value FROM settings WHERE key = ?").get(key)?.value as string | undefined;
}

export function setSetting(key: string, value: string) {
  database().prepare("INSERT INTO settings VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}

export async function getLegacyContact() {
  try {
    return await readFile(resolve(dataDirectory, "contact.json"), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}
