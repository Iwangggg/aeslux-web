import { AsyncLocalStorage } from "node:async_hooks";
import type { CatalogDatabase } from "../lib/catalog-database";

const catalogScope = new AsyncLocalStorage<{ db: CatalogDatabase; storage: DurableObjectStorage }>();

export function withCatalog<T>(db: CatalogDatabase, storage: DurableObjectStorage, callback: () => T) {
  return catalogScope.run({ db, storage }, callback);
}

function scope() {
  const state = catalogScope.getStore();
  if (!state) throw new Error("Catalog storage is unavailable outside its Durable Object.");
  return state;
}

export function database() {
  return scope().db;
}

export function catalogTransaction<T>(callback: (db: CatalogDatabase) => T): T {
  const { db, storage } = scope();
  return storage.transactionSync(() => callback(db));
}

export function getSetting(key: string) {
  return database().prepare("SELECT value FROM settings WHERE key = ?").get(key)?.value as string | undefined;
}

export function setSetting(key: string, value: string) {
  database().prepare("INSERT INTO settings VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}

export function getLegacyContact() {
  return undefined;
}

export function inDemoDatabase() {
  return false;
}

export function withDemoDatabase() {
  throw new Error("Demo sessions are unavailable in the public deployment.");
}
