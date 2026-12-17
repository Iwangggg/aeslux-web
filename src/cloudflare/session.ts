import type { SessionDriver } from "astro";
import { database } from "./database";
import { adminSessionTtlSeconds } from "../lib/session-config";

export const sessionSchema = `
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY, data TEXT NOT NULL, expires INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS session_expiration ON sessions(expires);
`;

export default function sessionDriver(): SessionDriver {
  return {
    async getItem(key) {
      const row = database().prepare("SELECT data FROM sessions WHERE id = ? AND expires > ?").get(key, Date.now());
      return typeof row?.data === "string" ? JSON.parse(row.data) : null;
    },
    async setItem(key, value) {
      const db = database();
      db.prepare("DELETE FROM sessions WHERE expires <= ?").run(Date.now());
      db.prepare("INSERT INTO sessions VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, expires = excluded.expires")
        .run(key, JSON.stringify(value), Date.now() + adminSessionTtlSeconds * 1000);
    },
    async removeItem(key) {
      database().prepare("DELETE FROM sessions WHERE id = ?").run(key);
    },
  };
}
