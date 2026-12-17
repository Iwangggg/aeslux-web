import { maxPhotoRequestBytes } from "../lib/photo-limits";
import { handle } from "@astrojs/cloudflare/handler";
import { DurableObject } from "cloudflare:workers";
import { createAccountIndexes, createTables, seedCatalog, type CatalogDatabase } from "../lib/catalog-database";
import { withCatalog } from "./database";
import { sessionSchema } from "./session";
import { AccountEmailOutbox, createAccountEmailOutbox } from "./account-email";

type ProductRow = [
  position: number, id: string, name: string, category: string, price: string,
  stock: number, minStock: number, description: string, imageUrl: string, revision: number,
];

interface Env {
  CATALOG: DurableObjectNamespace<Catalog>;
  AESLUX_CATALOG_BOOTSTRAP?: string;
  AESLUX_ACCOUNT_MAIL_URL?: string;
  AESLUX_ACCOUNT_MAIL_KEY?: string;
}

function bridgeDatabase(sql: SqlStorage): CatalogDatabase {
  return {
    exec(statement) {
      sql.exec(statement).toArray();
    },
    prepare(statement) {
      const execute = (...args: (string | number | null | Uint8Array)[]) => sql.exec(
        statement,
        ...args.map((value) => value instanceof Uint8Array ? new Uint8Array(value).buffer : value),
      );
      return {
        all: (...args) => execute(...args).toArray(),
        get: (...args) => execute(...args).toArray()[0],
        run: (...args) => {
          const cursor = execute(...args);
          cursor.toArray();
          return { changes: cursor.rowsWritten };
        },
      };
    },
  };
}

export class Catalog extends DurableObject<Env> {
  private readonly db: CatalogDatabase;
  private readonly accountEmail: AccountEmailOutbox;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const db = this.db = bridgeDatabase(ctx.storage.sql);
    this.accountEmail = new AccountEmailOutbox(db, ctx.storage, env);
    ctx.storage.transactionSync(() => {
      createTables(db);
      createAccountIndexes(db);
      db.exec(sessionSchema);
      if (!db.prepare("SELECT 1 FROM settings WHERE key = 'catalog_initialized'").get() && env.AESLUX_CATALOG_BOOTSTRAP) {
        const { products, contact } = JSON.parse(env.AESLUX_CATALOG_BOOTSTRAP) as { products: ProductRow[]; contact?: string };
        const insert = db.prepare(`
          INSERT INTO products (position, id, name, category, price, stock, min_stock, description, image_url, revision)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const product of products) insert.run(...product);
        if (contact) db.prepare("INSERT INTO settings VALUES ('contact', ?)").run(contact);
        db.prepare("INSERT INTO settings VALUES ('catalog_initialized', '1')").run();
      } else {
        seedCatalog(db);
      }
      createAccountEmailOutbox(db);
    });
    ctx.blockConcurrencyWhile(() => this.accountEmail.schedule());
  }

  async fetch(request: Request) {
    const response = await withCatalog(this.db, this.ctx.storage, () => handle(request, this.env, this.ctx));
    if (request.method === "POST" && response.status < 400) this.ctx.waitUntil(this.accountEmail.schedule());
    return response;
  }

  alarm() {
    return this.accountEmail.sendDue();
  }
}

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol === "http:" && url.hostname.endsWith(".workers.dev")) {
      url.protocol = "https:";
      return Response.redirect(url, 308);
    }
    if (Number(request.headers.get("content-length")) > maxPhotoRequestBytes) {
      return Response.json({ error: "Ukuran foto maksimal 3 MB." }, { status: 413 });
    }
    return env.CATALOG.getByName("aeslux-catalog").fetch(request);
  },
} satisfies ExportedHandler<Env>;
