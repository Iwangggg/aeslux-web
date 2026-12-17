import type { SessionDriver } from "astro";
import { database } from "./database";
import { adminSessionTtlSeconds } from "./session-config";

export default function sessionDriver(): SessionDriver {
  return {
    async getItem(key) {
      const db = await database();
      const row = await db.get<{ data: string }>("SELECT data FROM sessions WHERE id = ? AND expires > ?", [key, Date.now()]);
      return typeof row?.data === "string" ? JSON.parse(row.data) : null;
    },
    async setItem(key, value) {
      const db = await database();
      const now = Date.now();
      await db.exec("DELETE FROM sessions WHERE expires <= ?", [now]);
      await db.exec(
        "INSERT INTO sessions (id, data, expires) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data), expires = VALUES(expires)",
        [key, JSON.stringify(value), now + adminSessionTtlSeconds * 1000],
      );
    },
    async removeItem(key) {
      const db = await database();
      await db.exec("DELETE FROM sessions WHERE id = ?", [key]);
    },
  };
}
