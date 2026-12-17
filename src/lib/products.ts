import { randomUUID } from "node:crypto";
import { defaultProducts } from "../data/default-products";
import { catalogTransaction, database } from "#aeslux-database";
import { nowMsSql, reservedStockSql } from "./catalog-database";
import { defaultMinStock, maxStock } from "./stock";

import { maxPhotoBytes } from "./photo-limits";
const fields = `id, name, category, price, stock, min_stock AS minStock, description, revision,
  CASE WHEN image_bytes IS NULL THEN image_url ELSE CONCAT('/api/photos/', id, '?v=', revision) END AS image`;

type Product = {
  id: string;
  name: string;
  category: string;
  price: string;
  stock: number;
  minStock: number;
  description: string;
  image: string;
  revision: number;
};

export class ProductError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export async function listProducts(availability = false, featured = false) {
  const selected = availability
    ? fields.replace("price, stock,", `price, GREATEST(0, stock - (${reservedStockSql("products.position", nowMsSql)})) AS stock,`)
    : fields;
  const sort = featured ? "COALESCE((SELECT slot FROM featured_products WHERE product_position = products.position), 4), position DESC LIMIT 6" : "position DESC";
  const db = await database();
  return await db.query<Product>(`SELECT ${selected} FROM products ORDER BY ${sort}`);
}

export const featuredProductSlots = [1, 2, 3] as const;

export async function featuredProductChoices() {
  const db = await database();
  return await db.query<{ id: string; name: string; slot: number | null }>(`
    SELECT id, name, (SELECT slot FROM featured_products WHERE product_position = products.position) AS slot
    FROM products ORDER BY name, id
  `);
}

export async function setFeaturedProducts(ids: string[]) {
  if (ids.length !== featuredProductSlots.length || ids.some((id) => id.length > 64)) {
    throw new ProductError("Pilih maksimal tiga barang untuk beranda.");
  }

  await catalogTransaction(async (db) => {
    const entries = new Map<number, number>();
    for (const [index, id] of ids.entries()) {
      if (!id) continue;
      const product = await db.get<{ position: number }>("SELECT position FROM products WHERE id = ?", [id]);
      if (!product) throw new ProductError("Barang sudah berubah. Pilih kembali barangnya.", 409);
      const position = Number(product.position);
      if (entries.has(position)) throw new ProductError("Pilih barang yang berbeda di setiap posisi.");
      entries.set(position, featuredProductSlots[index]);
    }
    await db.exec("DELETE FROM featured_products");
    for (const [position, slot] of entries) {
      await db.exec("INSERT INTO featured_products (slot, product_position) VALUES (?, ?)", [slot, position]);
    }
  });
}

async function findProduct(id: string) {
  const db = await database();
  return await db.get<Product>(`SELECT ${fields} FROM products WHERE id = ?`, [id]);
}

export async function getProductPhoto(id: string) {
  const db = await database();
  return await db.get<{ bytes: Uint8Array; mime: string }>(
    "SELECT image_bytes AS bytes, image_type AS mime FROM products WHERE id = ? AND image_bytes IS NOT NULL",
    [id],
  );
}

function formText(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

function stockValue(value: string, label = "stok") {
  if (!/^\d{1,7}$/.test(value) || Number(value) > maxStock) throw new ProductError(`Masukkan ${label} dalam bilangan bulat antara 0 dan 9.999.999.`);
  return Number(value);
}

const stockConflict = () => new ProductError("Data barang sudah berubah. Muat ulang halaman, lalu coba lagi.", 409);

export function imageMime(buffer: Buffer) {
  if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

async function getImage(form: FormData) {
  const file = form.get("imageFile");
  if (file instanceof File && file.size) {
    if (file.size > maxPhotoBytes) throw new ProductError("Ukuran foto maksimal 3 MB.", 413);
    const buffer = Buffer.from(await file.arrayBuffer());
    const mime = imageMime(buffer);
    if (!mime) throw new ProductError("Pilih foto JPG, PNG, atau WebP.");
    return { url: "", bytes: buffer, mime };
  }

  const url = formText(form, "imageUrl");
  if (!url) return { url: "", bytes: null, mime: null };
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password || url.length > 2000) throw new Error();
    return { url: parsed.href, bytes: null, mime: null };
  } catch {
    throw new ProductError("Tautan foto harus berupa URL HTTP atau HTTPS yang valid.");
  }
}

export async function writeProduct(form: FormData) {
  try {
    return await writeProductData(form);
  } catch (error) {
    if (String(error).includes("reserved_stock")) throw new ProductError("Stok tersedia sedang ditahan untuk pesanan. Periksa pesanan sebelum mengurangi stok.", 409);
    throw error;
  }
}

async function writeProductData(form: FormData) {
  const action = formText(form, "action");
  const currentId = formText(form, "currentId");
  const db = await database();

  if (action === "delete") {
    try {
      const result = await db.exec("DELETE FROM products WHERE id = ? AND revision = ?", [currentId, Number(formText(form, "revision"))]);
      if (!result.changes) throw stockConflict();
    } catch (error) {
      if (String(error).includes("active_order_product")) throw new ProductError("Selesaikan pesanan aktif yang memuat barang ini sebelum menghapusnya.", 409);
      throw error;
    }
    return { id: currentId };
  }

  if (action === "stock") {
    const delta = formText(form, "delta");
    const revision = Number(formText(form, "revision"));
    const result = delta === "1" || delta === "-1"
      ? await db.exec(
        "UPDATE products SET stock = LEAST(9999999, GREATEST(0, CAST(stock AS SIGNED) + ?)), revision = revision + 1 WHERE id = ? AND (? = 0 OR revision = ?)",
        [Number(delta), currentId, revision, revision],
      )
      : await db.exec(
        "UPDATE products SET stock = ?, revision = revision + 1 WHERE id = ? AND revision = ?",
        [stockValue(formText(form, "stock")), currentId, revision],
      );
    if (!result.changes) throw stockConflict();
    return { product: await findProduct(currentId) };
  }

  if (action !== "create" && action !== "edit" && action !== "import") throw new ProductError("Tindakan tidak dikenali.");
  const id = formText(form, "id") || (action === "create" ? "MRK-" + randomUUID().slice(0, 8).toUpperCase() : currentId);
  if (!/^[\p{L}\p{N}_. -]{1,64}$/u.test(id) || !/[\p{L}\p{N}]/u.test(id)) throw new ProductError("Kode barang harus 1–64 karakter berupa huruf, angka, spasi, titik, garis bawah, atau tanda hubung.");
  const name = formText(form, "name");
  const category = formText(form, "category");
  const price = formText(form, "price");
  const description = formText(form, "description");
  const stock = stockValue(formText(form, "stock"));
  const minStock = form.has("minStock") ? stockValue(formText(form, "minStock"), "batas minimum restock") : null;
  if (!name || name.length > 160 || !category || category.length > 120 || !price || price.length > 64 || !description || description.length > 3000) {
    throw new ProductError("Isi nama, kategori, harga, dan deskripsi sesuai batas pada formulir.");
  }
  const image = await getImage(form);

  try {
    if (action === "create" || action === "import") {
      const existing = action === "import" ? await findProduct(id) : undefined;
      if (existing) {
        const seed = await db.get("SELECT 1 FROM products WHERE id = ? AND revision = 1", [id]);
        if (!seed || !defaultIds.has(id.toUpperCase())) return { id, skipped: true };
        const unchanged = existing.name === name && existing.category === category && existing.price === price
          && existing.stock === stock && existing.minStock === (minStock ?? existing.minStock)
          && existing.description === description && existing.image === image.url && !image.bytes;
        if (unchanged) return { id, skipped: true };
        const updated = await db.exec(
          "UPDATE products SET name=?, category=?, price=?, stock=?, min_stock=COALESCE(?, min_stock), description=?, image_url=?, image_bytes=?, image_type=?, revision=revision+1 WHERE id=? AND revision=1",
          [name, category, price, stock, minStock, description, image.url, image.bytes, image.mime, id],
        );
        return { id, skipped: !updated.changes };
      }
      await db.exec(
        "INSERT INTO products (id, name, category, price, stock, min_stock, description, image_url, image_bytes, image_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [id, name, category, price, stock, minStock ?? defaultMinStock, description, image.url, image.bytes, image.mime],
      );
    } else {
      const replaceImage = Number(Boolean(image.bytes || image.url));
      const result = await db.exec(
        `UPDATE products SET id=?, name=?, category=?, price=?, stock=?, min_stock=COALESCE(?, min_stock), description=?,
          image_url=CASE WHEN ? THEN ? ELSE image_url END,
          image_bytes=CASE WHEN ? THEN ? ELSE image_bytes END,
          image_type=CASE WHEN ? THEN ? ELSE image_type END, revision=revision+1 WHERE id=? AND revision=?`,
        [id, name, category, price, stock, minStock, description, replaceImage, image.url, replaceImage, image.bytes, replaceImage, image.mime, currentId, Number(formText(form, "revision"))],
      );
      if (!result.changes) throw stockConflict();
    }
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
    if (code === "ER_DUP_ENTRY" || String(error).includes("Duplicate entry")) throw new ProductError("Kode barang sudah dipakai.", 409);
    throw error;
  }
  return { id, product: await findProduct(id) };
}

const defaultIds = new Set(defaultProducts.map((product) => product.id));
