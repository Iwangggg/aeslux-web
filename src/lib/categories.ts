import { catalogTransaction, database } from "#aeslux-database";

export type Category = {
  id: number;
  name: string;
  productCount: number;
};

export class CategoryError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

function normalizeName(raw: unknown) {
  const name = String(raw ?? "").trim().replace(/\s+/g, " ");
  if (!name) throw new CategoryError("Nama kategori wajib diisi.");
  if (name.length > 120) throw new CategoryError("Nama kategori maksimal 120 karakter.");
  return name;
}

function parseCategoryId(raw: unknown) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new CategoryError("Kategori tidak valid.");
  return id;
}

function isDuplicateError(error: unknown) {
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
  return code === "ER_DUP_ENTRY" || String(error).includes("Duplicate entry");
}

export type CategorySort = "asc" | "desc" | "most_products" | "newest" | "oldest";

export type CategoryListOptions = {
  sort?: CategorySort | string;
  hideEmpty?: boolean;
};

function orderClause(sort?: string) {
  switch (sort) {
    case "desc":
      return "c.name DESC";
    case "most_products":
      return "productCount DESC, c.name ASC";
    case "newest":
      return "c.id DESC";
    case "oldest":
      return "c.id ASC";
    default:
      return "c.name ASC";
  }
}

export async function listCategories(options: CategoryListOptions = {}): Promise<Category[]> {
  const db = await database();
  const having = options.hideEmpty ? "HAVING COUNT(p.position) > 0" : "";
  const rows = await db.query<{ id: number; name: string; productCount: number }>(`
    SELECT c.id, c.name, COUNT(p.position) AS productCount
    FROM categories c
    LEFT JOIN products p ON TRIM(p.category) = c.name
    GROUP BY c.id, c.name
    ${having}
    ORDER BY ${orderClause(options.sort)}
  `);
  return rows.map((row) => ({
    id: Number(row.id),
    name: String(row.name),
    productCount: Number(row.productCount ?? 0),
  }));
}

export async function createCategory(rawName: unknown): Promise<Category> {
  const name = normalizeName(rawName);
  const db = await database();
  try {
    const result = await db.exec(
      "INSERT INTO categories (name, created_at) VALUES (?, ?)",
      [name, new Date().toISOString()],
    );
    return { id: Number(result.insertId), name, productCount: 0 };
  } catch (error) {
    if (isDuplicateError(error)) throw new CategoryError("Kategori tersebut sudah ada.", 409);
    throw error;
  }
}

export async function updateCategory(rawId: unknown, rawName: unknown): Promise<Category> {
  const id = parseCategoryId(rawId);
  const name = normalizeName(rawName);
  try {
    return await catalogTransaction(async (db) => {
      const existing = await db.get<{ id: number; name: string }>(
        "SELECT id, name FROM categories WHERE id = ?",
        [id],
      );
      if (!existing) throw new CategoryError("Kategori tidak ditemukan.", 404);

      if (existing.name !== name) {
        await db.exec("UPDATE categories SET name = ? WHERE id = ?", [name, id]);
        await db.exec("UPDATE products SET category = ? WHERE TRIM(category) = ?", [name, existing.name]);
      }

      const countRow = await db.get<{ total: number }>(
        "SELECT COUNT(*) AS total FROM products WHERE TRIM(category) = ?",
        [name],
      );
      return { id, name, productCount: Number(countRow?.total ?? 0) };
    });
  } catch (error) {
    if (error instanceof CategoryError) throw error;
    if (isDuplicateError(error)) throw new CategoryError("Nama kategori sudah digunakan.", 409);
    throw error;
  }
}

export async function deleteCategory(rawId: unknown): Promise<{ id: number }> {
  const id = parseCategoryId(rawId);
  const db = await database();
  const result = await db.exec("DELETE FROM categories WHERE id = ?", [id]);
  if (!result.changes) throw new CategoryError("Kategori tidak ditemukan.", 404);
  return { id };
}
