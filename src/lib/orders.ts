import { createHmac, randomUUID } from "node:crypto";
import { catalogTransaction, database } from "#aeslux-database";
import { nowMsSql, reservedStockSql, type CatalogDatabase } from "./catalog-database";
import { ProductError } from "./products";
import { maxStock } from "./stock";
import { marketplaces, marketplaceShips } from "./sales-channels";
import { pageCount, readPage } from "./pagination";

export const orderStatuses = {
  pending: "Menunggu pembayaran",
  paid: "Siap dikirim",
  shipped: "Dalam pengiriman",
  received: "Sudah diterima",
  cancelled: "Dibatalkan",
};
export const orderChannels = ["WhatsApp", ...marketplaces.map(({ label }) => label), "Langsung", "Lainnya"] as const;
export const maxOrderItems = 20;

export const orderSourceLabel = (channel: string) => (channel === "Langsung" ? "Di toko" : channel);

type Status = Exclude<keyof typeof orderStatuses, "received">;
export const orderFilters = {
  all: "Semua", pending: "Menunggu bayar", paid: "Siap diproses", shipped: "Dikirim",
  received: "Selesai", cancelled: "Dibatalkan",
} satisfies Record<Status | "received" | "all", string>;
type OrderFilter = keyof typeof orderFilters;
type OrderListContext = { filter: OrderFilter; query: string; page: number };

export function readOrderList(params: URLSearchParams): OrderListContext {
  const status = params.get("status") ?? "all";
  return {
    filter: Object.hasOwn(orderFilters, status) ? status as OrderFilter : "all",
    query: (params.get("q") ?? "").trim().slice(0, 120),
    page: readPage(params.get("halaman")),
  };
}

function orderListParams({ filter, query, page }: OrderListContext) {
  const params = new URLSearchParams();
  if (filter !== "all") params.set("status", filter);
  if (query) params.set("q", query);
  if (page > 1) params.set("halaman", String(page));
  return params;
}

export function orderListHref(context: OrderListContext) {
  const query = orderListParams(context).toString();
  return query ? "/admin/pesanan?" + query : "/admin/pesanan";
}

export function orderDetailHref(id: string, context: OrderListContext) {
  const params = orderListParams(context);
  params.set("id", id);
  return "/admin/pesanan/detail?" + params;
}
export const fulfillmentLabels = { shipping: "Kirim ke pembeli", pickup: "Ambil di toko" } as const;
type Fulfillment = keyof typeof fulfillmentLabels;
type Order = {
  id: string;
  reference: string;
  channel: string;
  status: Status;
  fulfillment: Fulfillment;
  created_at: string;
  paid_at: string | null;
  shipped_at: string | null;
  cancelled_at: string | null;
  tracking: string;
  received_at: string | null;
  until_ms: number | null;
  has_proof: number;
};
type OrderItem = { product_position: number; product_code: string; product_name: string; quantity: number };
type ProductChoice = { position: number; id: string; name: string; stock: number };

const idPattern = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/;
const orderDateFormats = new Map<string, Intl.DateTimeFormat>();
export function orderDate(date: string, language = "id") {
  let format = orderDateFormats.get(language);
  if (!format) {
    format = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });
    orderDateFormats.set(language, format);
  }
  return format.format(new Date(date));
}
export const orderNumber = (id: string) => `PO-${id.replaceAll("-", "").slice(0, 12).toUpperCase()}`;

export const orderStatus = (order: Order) => (order.received_at ? "received" : order.status);

export const orderStatusLabel = (order: Order) =>
  orderStatus(order) === "paid" && order.fulfillment === "pickup" ? "Siap diambil" : orderStatuses[orderStatus(order)];

const orderDetails = `o.*, d.received_at, r.until_ms,
  CASE WHEN o.channel IN (${marketplaces.map(({ label }) => `'${label}'`).join(", ")}) THEN 'shipping'
    ELSE COALESCE(f.method, CASE WHEN o.channel = 'Langsung' THEN 'pickup' ELSE 'shipping' END) END AS fulfillment,
  EXISTS (SELECT 1 FROM order_proofs WHERE order_id = o.id) AS has_proof`;
const orderFrom = `FROM orders o LEFT JOIN order_deliveries d ON d.order_id = o.id
  LEFT JOIN order_reservations r ON r.order_id = o.id
  LEFT JOIN order_fulfillment f ON f.order_id = o.id`;

export async function orderProducts() {
  const db = await database();
  return await db.query<ProductChoice>(
    `SELECT position, id, name, GREATEST(0, stock - (${reservedStockSql("products.position", nowMsSql)})) AS stock FROM products ORDER BY name, id`,
  );
}

const orderSearch = `WHERE (? = 'all' OR (o.status = ? AND d.received_at IS NULL) OR (? = 'received' AND d.received_at IS NOT NULL))
  AND (LOCATE(LOWER(?), LOWER(o.reference)) > 0 OR LOCATE(LOWER(?), LOWER(CONCAT('PO-', REPLACE(o.id, '-', '')))) > 0 OR ? = '')`;
const orderSort = "ORDER BY o.created_at DESC, o.id DESC";
const orderPageSize = 12;

function orderSearchArgs({ filter, query }: OrderListContext) {
  return [filter, filter, filter, query, query, query];
}

export async function listOrders(context: OrderListContext) {
  const args = orderSearchArgs(context);
  const db = await database();
  const total = Number((await db.get<{ count: number }>(`SELECT COUNT(*) AS count ${orderFrom} ${orderSearch}`, args))?.count ?? 0);
  const count = pageCount(total, orderPageSize);
  const page = Math.min(context.page, count);
  const rows = await db.query<Order & { units: number }>(
    `SELECT ${orderDetails}, (SELECT SUM(quantity) FROM order_items WHERE order_id = o.id) AS units
     ${orderFrom} ${orderSearch} ${orderSort} LIMIT ? OFFSET ?`,
    [...args, orderPageSize, (page - 1) * orderPageSize],
  );
  return { rows, page, count };
}

export async function orderNeighbors(id: string, context: OrderListContext) {
  const db = await database();
  const neighbors = await db.get<{ previous: string | null; next: string | null; position: number }>(
    `WITH ordered AS (
      SELECT o.id, LAG(o.id) OVER (${orderSort}) AS previous, LEAD(o.id) OVER (${orderSort}) AS next,
        ROW_NUMBER() OVER (${orderSort}) AS position
      ${orderFrom} ${orderSearch}
    )
    SELECT previous, next, position FROM ordered WHERE id = ?`,
    [...orderSearchArgs(context), id],
  );
  return {
    previous: neighbors?.previous ? orderDetailHref(neighbors.previous, { ...context, page: pageCount(neighbors.position - 1, orderPageSize) }) : undefined,
    next: neighbors?.next ? orderDetailHref(neighbors.next, { ...context, page: pageCount(neighbors.position + 1, orderPageSize) }) : undefined,
    list: orderListHref({ ...context, page: neighbors ? pageCount(neighbors.position, orderPageSize) : context.page }),
  };
}

export async function findOrder(id: string, existingDb?: CatalogDatabase) {
  if (!idPattern.test(id)) return;
  const db = existingDb ?? await database();
  const row = await db.get<Order>(`SELECT ${orderDetails} ${orderFrom} WHERE o.id = ?`, [id]);
  if (!row) return;
  const items = await db.query<OrderItem>("SELECT * FROM order_items WHERE order_id = ? ORDER BY product_position", [id]);
  return { ...row, items };
}

function text(form: FormData, field: string) {
  const value = form.get(field);
  return typeof value === "string" ? value.trim() : "";
}

async function changeStock(db: CatalogDatabase, items: OrderItem[], restore: boolean) {
  const sql = `
    UPDATE products SET stock = CAST(stock AS SIGNED) + ?, revision = revision + 1
    WHERE position = ? AND CAST(stock AS SIGNED) + ? BETWEEN (${reservedStockSql("products.position", nowMsSql)}) AND ${maxStock}
  `;
  for (const item of items) {
    const amount = restore ? item.quantity : -item.quantity;
    if (!(await db.exec(sql, [amount, item.product_position, amount])).changes) {
      const message = restore ? `Stok ${item.product_name} tidak dapat dikembalikan. Periksa jumlah stok barang.`
        : `Stok ${item.product_name} kurang untuk menyetujui ${item.quantity} unit. Tambah stok dulu di Pemantauan Stok.`;
      throw new ProductError(message, 409);
    }
  }
}

export const holdMinutes = 20;
export class AvailabilityError extends ProductError {
  constructor(readonly productName: string, readonly available: number) {
    super(`Stok ${productName} tersisa ${available} unit.`, 409);
  }
}

async function reservationKey(db: CatalogDatabase, address: string) {
  await db.exec("INSERT IGNORE INTO settings (`key`, value) VALUES ('order_client_salt', ?)", [randomUUID()]);
  const row = await db.get<{ value: string }>("SELECT value FROM settings WHERE `key` = 'order_client_salt'");
  return createHmac("sha256", row?.value ?? "").update(address).digest("hex");
}

export async function createOrder(form: FormData, onlineAddress?: string) {
  const id = text(form, "orderId");
  const reference = text(form, "reference");
  const channel = text(form, "channel");
  const products = form.getAll("product");
  const quantities = form.getAll("quantity");
  const recordedByAdmin = onlineAddress === undefined;
  const paid = recordedByAdmin && form.get("paid") === "yes";
  const method = recordedByAdmin && !marketplaceShips(channel) ? text(form, "fulfillment") : "shipping";
  if (method && method !== "shipping" && method !== "pickup") {
    throw new ProductError("Pilih cara terima barang.");
  }
  if (!idPattern.test(id) || !reference || reference.length > 120 || !orderChannels.some((option) => channel === option)) {
    throw new ProductError("Isi nama pembeli atau no. pesanan dan pilih sumber pesanan.");
  }
  if (!products.length || products.length > maxOrderItems || products.length !== quantities.length) {
    throw new ProductError(`Masukkan 1–${maxOrderItems} baris barang.`);
  }

  return await catalogTransaction(async (db) => {
    const clientKey = onlineAddress ? await reservationKey(db, onlineAddress) : undefined;
    const existing = await findOrder(id, db);
    if (existing) {
      if (clientKey) {
        const matching = (await db.get("SELECT 1 FROM order_reservations WHERE order_id = ? AND client_key = ?", [id, clientKey]))
          && existing.status === "pending" && (existing.until_ms ?? 0) > Date.now()
          && existing.channel === channel && existing.reference === reference
          && existing.items.length === 1 && existing.items[0].product_code === products[0]
          && existing.items[0].quantity === Number(quantities[0]);
        if (!matching) throw new ProductError("Mulai pesanan baru untuk mengirim permintaan ini.", 409);
      }
      return { id, paid: Boolean(existing.paid_at), created: false, until: existing.until_ms, items: existing.items };
    }
    const time = Date.now();
    if (clientKey) {
      const counts = await db.get<{ recent: number; active: number }>(
        `SELECT COUNT(*) AS recent, COALESCE(SUM(
          CASE WHEN o.status = 'pending' AND r.until_ms > ? THEN 1 ELSE 0 END
        ), 0) AS active FROM order_reservations r JOIN orders o ON o.id = r.order_id
          WHERE client_key = ? AND until_ms > ?`,
        [time, clientKey, time - 40 * 60_000],
      );
      if (Number(counts?.recent) >= 6 || Number(counts?.active) >= 2)
        throw new ProductError("Anda sudah punya permintaan yang baru dikirim. Hubungi toko untuk melanjutkan.", 429);
    }
    const items = new Map<number, OrderItem>();
    for (const [index, code] of products.entries()) {
      const raw = quantities[index];
      if (typeof code !== "string" || !code || code.length > 64 || typeof raw !== "string" || !/^\d{1,7}$/.test(raw) || Number(raw) < 1 || Number(raw) > maxStock) {
        throw new ProductError("Pilih barang dan masukkan jumlah minimal 1 unit pada tiap baris.");
      }
      const product = await db.get<ProductChoice>(
        `SELECT position, id, name, GREATEST(0, CAST(stock AS SIGNED) - (${reservedStockSql("products.position", "?")})) AS stock FROM products WHERE id = ?`,
        [time, code],
      );
      if (!product) throw new ProductError("Ada barang yang sudah berubah. Pilih kembali barangnya.", 409);
      const quantity = (items.get(product.position)?.quantity ?? 0) + Number(raw);
      if (quantity > maxStock) throw new ProductError(`Jumlah ${product.name} melebihi batas.`);
      if (quantity > product.stock) throw new AvailabilityError(product.name, product.stock);
      items.set(product.position, { product_position: product.position, product_code: product.id, product_name: product.name, quantity });
    }
    const now = new Date(time).toISOString();
    await db.exec(
      "INSERT INTO orders (id, reference, channel, status, created_at, paid_at) VALUES (?, ?, ?, ?, ?, ?)",
      [id, reference, channel, paid ? "paid" : "pending", now, paid ? now : null],
    );
    if (method) await db.exec("INSERT INTO order_fulfillment (order_id, method) VALUES (?, ?)", [id, method]);
    for (const item of items.values()) {
      await db.exec(
        "INSERT INTO order_items (order_id, product_position, product_code, product_name, quantity) VALUES (?, ?, ?, ?, ?)",
        [id, item.product_position, item.product_code, item.product_name, item.quantity],
      );
    }
    const orderItems = [...items.values()];
    if (paid) await changeStock(db, orderItems, false);
    const until = paid ? null : time + holdMinutes * 60_000;
    if (until) await db.exec("INSERT INTO order_reservations (order_id, until_ms, client_key) VALUES (?, ?, ?)", [id, until, clientKey ?? ""]);
    return { id, paid, created: true, until, items: orderItems };
  });
}

export async function updateOrder(id: string, form: FormData) {
  const action = text(form, "action");
  return await catalogTransaction(async (db) => {
    const order = await findOrder(id, db);
    if (!order) throw new ProductError("Pesanan tidak ditemukan.", 404);
    const now = new Date().toISOString();

    if (action === "approve" && order.status === "pending") {
      if (order.until_ms && !order.has_proof) throw new ProductError("Simpan bukti pembayaran terlebih dahulu.");
      await db.exec("UPDATE orders SET status = 'paid', paid_at = ? WHERE id = ?", [now, id]);
      await changeStock(db, order.items, false);
      return "Pembayaran disetujui. Stok barang sudah dikurangi.";
    }
    if (action === "ship" && order.status === "paid" && order.fulfillment === "shipping" && !order.received_at) {
      const tracking = text(form, "tracking");
      if (tracking.length > 120) throw new ProductError("Nomor resi maksimal 120 karakter.");
      await db.exec("UPDATE orders SET status = 'shipped', shipped_at = ?, tracking = ? WHERE id = ?", [now, tracking, id]);
      return "Pesanan ditandai sudah dikirim.";
    }
    const pickupReady = order.status === "paid" && order.fulfillment === "pickup";
    if (action === "receive" && !order.received_at && (order.status === "shipped" || pickupReady)) {
      await db.exec("INSERT INTO order_deliveries (order_id, received_at) VALUES (?, ?)", [id, now]);
      return pickupReady ? "Pesanan selesai. Barang sudah diserahkan." : "Pesanan ditandai sudah diterima.";
    }
    if (action === "cancel" && !order.received_at && order.status !== "cancelled") {
      if (order.status === "shipped" && form.get("returned") !== "yes")
        throw new ProductError("Konfirmasi barang sudah kembali sebelum mengembalikan stok.");
      if (order.paid_at) await changeStock(db, order.items, true);
      await db.exec("UPDATE orders SET status = 'cancelled', cancelled_at = ? WHERE id = ?", [now, id]);
      return order.paid_at || (order.until_ms ?? 0) > Date.now() ? "Pesanan dibatalkan. Stok tersedia kembali." : "Pesanan dibatalkan.";
    }
    throw new ProductError("Status pesanan sudah berubah. Periksa status terakhir sebelum melanjutkan.", 409);
  });
}

export async function incomingOrders() {
  const checkedAt = new Date().toISOString();
  const db = await database();
  const rows = await db.query<Pick<Order, "id" | "channel" | "reference"> & { createdAt: string; total: number }>(
    `SELECT o.id, o.channel, o.reference, o.created_at AS createdAt, COUNT(*) OVER () AS total
     FROM orders o WHERE o.status = 'pending' ${orderSort} LIMIT 20`,
  );
  return {
    checkedAt,
    count: rows[0]?.total ?? 0,
    entries: rows.map(({ id, channel, reference, createdAt }) => ({ id, channel, reference, createdAt })),
  };
}

export async function ordersForExport() {
  const db = await database();
  const orders = await db.query<Order & { units: number }>(
    `SELECT ${orderDetails}, (SELECT SUM(quantity) FROM order_items WHERE order_id = o.id) AS units
     ${orderFrom} ORDER BY o.created_at DESC, o.id DESC`,
  );
  const items = await db.query<OrderItem & { order_id: string }>(
    "SELECT * FROM order_items ORDER BY order_id, product_position",
  );
  return { orders, items };
}
