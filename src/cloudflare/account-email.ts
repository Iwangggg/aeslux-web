import { createHmac } from "node:crypto";
import type { CatalogDatabase } from "../lib/catalog-database";

export function createAccountEmailOutbox(db: CatalogDatabase) {
  db.exec(`
    DROP TRIGGER IF EXISTS queue_stock_email_on_insert;
    DROP TRIGGER IF EXISTS queue_stock_email_when_critical;
    DROP TRIGGER IF EXISTS clear_recovered_stock_email;
    DROP TRIGGER IF EXISTS queue_stock_email_for_new_admin;

    CREATE TABLE IF NOT EXISTS account_email_outbox (
      id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
      kind TEXT NOT NULL,
      recipient TEXT NOT NULL,
      username TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      next_attempt INTEGER NOT NULL DEFAULT 0
    );
    CREATE TRIGGER IF NOT EXISTS alert_account_registered
      AFTER INSERT ON admin_accounts WHEN NEW.email IS NOT NULL
      BEGIN
        INSERT INTO account_email_outbox (kind, recipient, username) VALUES ('registered', NEW.email, NEW.username);
      END;
    CREATE TRIGGER IF NOT EXISTS alert_account_password
      AFTER UPDATE OF password_hash ON admin_accounts WHEN NEW.password_hash <> OLD.password_hash AND NEW.email IS NOT NULL
      BEGIN
        INSERT INTO account_email_outbox (kind, recipient, username) VALUES ('password', NEW.email, NEW.username);
      END;
    CREATE TRIGGER IF NOT EXISTS alert_account_profile
      AFTER UPDATE OF username, email ON admin_accounts
      WHEN (OLD.username COLLATE BINARY IS NOT NEW.username OR OLD.email IS NOT NEW.email) AND NEW.email IS NOT NULL
      BEGIN
        INSERT INTO account_email_outbox (kind, recipient, username) VALUES ('profile', NEW.email, NEW.username);
        INSERT INTO account_email_outbox (kind, recipient, username)
        SELECT 'previous_email', OLD.email, OLD.username WHERE OLD.email IS NOT NULL AND OLD.email IS NOT NEW.email;
      END;
  `);
}

interface MailConfig {
  AESLUX_ACCOUNT_MAIL_URL?: string;
  AESLUX_ACCOUNT_MAIL_KEY?: string;
}

export class AccountEmailOutbox {
  private readonly db: CatalogDatabase;
  private readonly storage: DurableObjectStorage;
  private readonly config?: { url: string; key: string };

  constructor(db: CatalogDatabase, storage: DurableObjectStorage, env: MailConfig) {
    this.db = db;
    this.storage = storage;
    const url = env.AESLUX_ACCOUNT_MAIL_URL;
    const key = env.AESLUX_ACCOUNT_MAIL_KEY;
    if (url && key && /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) this.config = { url, key };
  }

  async schedule() {
    if (!this.config) return;
    const due = this.db.prepare("SELECT MIN(next_attempt) AS due FROM account_email_outbox").get()?.due;
    if (typeof due !== "number") return;
    const deadline = Math.max(Date.now() + 1_000, due);
    const alarm = await this.storage.getAlarm();
    if (alarm === null || deadline < alarm) await this.storage.setAlarm(deadline);
  }

  async sendDue() {
    if (!this.config) return;
    for (let index = 0; index < 3; index++) {
      const mail = this.db.prepare(`
        SELECT id, kind, recipient, username, attempts FROM account_email_outbox
        WHERE next_attempt <= ? ORDER BY next_attempt, rowid LIMIT 1
      `).get(Date.now()) as { id: string; kind: string; recipient: string; username: string; attempts: number } | undefined;
      if (!mail) break;
      try {
        const payload = JSON.stringify({ id: mail.id, kind: mail.kind, to: mail.recipient, username: mail.username, sentAt: Date.now() });
        const signature = createHmac("sha256", this.config.key).update(payload).digest("base64url");
        const response = await fetch(this.config.url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ payload, signature }),
          signal: AbortSignal.timeout(12_000),
        });
        if (!response.ok || (await response.json() as { ok?: boolean }).ok !== true) throw new Error("Mail sender rejected the request.");
        this.db.prepare("DELETE FROM account_email_outbox WHERE id = ?").run(mail.id);
      } catch {
        const delay = Math.min(60 * 60_000, 60_000 * 2 ** Math.min(mail.attempts, 8));
        this.db.prepare("UPDATE account_email_outbox SET attempts = attempts + 1, next_attempt = ? WHERE id = ?").run(Date.now() + delay, mail.id);
      }
    }
    await this.schedule();
  }
}
