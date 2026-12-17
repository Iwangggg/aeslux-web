import mysql, { type Pool, type PoolConnection, type ResultSetHeader, type RowDataPacket } from "mysql2/promise";
import { createTables, seedCatalog, type Binding, type CatalogDatabase, type Row } from "./catalog-database";

try {
  process.loadEnvFile?.();
} catch {
  // Ignore when .env is absent and variables are supplied by the host environment.
}

let pool: Pool | undefined;
let initialized: Promise<void> | undefined;

function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: process.env.DB_HOST || "127.0.0.1",
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || "root",
      password: process.env.DB_PASSWORD || "",
      database: process.env.DB_NAME || "aesluxindodb",
      waitForConnections: true,
      connectionLimit: 10,
      namedPlaceholders: false,
      charset: "utf8mb4",
    });
  }
  return pool;
}

function wrapRunner(runner: Pool | PoolConnection): CatalogDatabase {
  return {
    async query<T extends Row = Row>(sql: string, params: Binding[] = []): Promise<T[]> {
      const [rows] = await runner.query<RowDataPacket[]>(sql, params);
      return rows as unknown as T[];
    },
    async get<T extends Row = Row>(sql: string, params: Binding[] = []): Promise<T | undefined> {
      const [rows] = await runner.query<RowDataPacket[]>(sql, params);
      return rows[0] as unknown as T | undefined;
    },
    async exec(sql: string, params: Binding[] = []): Promise<{ changes: number; insertId: number }> {
      const [result] = await runner.query<ResultSetHeader>(sql, params);
      return { changes: result.affectedRows ?? 0, insertId: Number(result.insertId ?? 0) };
    },
  };
}

async function ensureInitialized() {
  if (!initialized) {
    initialized = (async () => {
      const db = wrapRunner(getPool());
      await createTables(db);
      await seedCatalog(db);
    })().catch((error) => {
      initialized = undefined;
      throw error;
    });
  }
  await initialized;
}

export async function database(): Promise<CatalogDatabase> {
  await ensureInitialized();
  return wrapRunner(getPool());
}

export async function catalogTransaction<T>(callback: (db: CatalogDatabase) => Promise<T>): Promise<T> {
  await ensureInitialized();
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const result = await callback(wrapRunner(connection));
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function getSetting(key: string): Promise<string | undefined> {
  const db = await database();
  const row = await db.get<{ value: string }>("SELECT value FROM settings WHERE `key` = ?", [key]);
  return typeof row?.value === "string" ? row.value : undefined;
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = await database();
  await db.exec(
    "INSERT INTO settings (`key`, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)",
    [key, value],
  );
}
