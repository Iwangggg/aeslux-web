import { database } from "#aeslux-database";
import { ProductError } from "./products";

interface Review {
  id: number;
  name: string;
  company: string;
  message: string;
  rating: number;
  date: string;
}

export async function latestReviews() {
  const db = await database();
  return await db.query("SELECT name, company, message, rating, date FROM feedback ORDER BY date DESC, id DESC LIMIT 5");
}

export async function adminReviews(requestedPage: number) {
  const db = await database();
  const pageSize = 10;
  const count = Number((await db.get<{ count: number }>("SELECT COUNT(*) AS count FROM feedback"))?.count ?? 0);
  const pageCount = Math.max(1, Math.ceil(count / pageSize));
  const page = Number.isSafeInteger(requestedPage) ? Math.min(Math.max(1, requestedPage), pageCount) : 1;
  const entries = await db.query<Review & Record<string, unknown>>(
    "SELECT id, name, company, message, rating, date FROM feedback ORDER BY date DESC, id DESC LIMIT ? OFFSET ?",
    [pageSize, (page - 1) * pageSize],
  );
  return { entries, page, pageCount };
}

export async function deleteReview(form: FormData) {
  const id = Number(form.get("reviewId"));
  const date = form.get("reviewDate");
  if (!Number.isSafeInteger(id) || id < 1 || typeof date !== "string" || date.length > 32 || !Number.isFinite(Date.parse(date))) {
    throw new ProductError("Ulasan tidak valid. Muat ulang halaman dan coba lagi.");
  }
  const db = await database();
  return Boolean((await db.exec("DELETE FROM feedback WHERE id = ? AND date = ?", [id, date])).changes);
}

export async function saveReview(form: FormData, originalDate?: string) {
  const name = String(form.get("name") ?? "").trim();
  const company = String(form.get("company") ?? "").trim();
  const message = String(form.get("message") ?? "").trim();
  const rating = Number(form.get("rating"));
  if (!name || name.length > 100 || company.length > 120 || !message || message.length > 2000 || ![1, 2, 3, 4, 5].includes(rating)) {
    throw new ProductError("Isi nama, penilaian, dan ulasan sesuai batas pada formulir.");
  }
  const date = originalDate && Number.isFinite(Date.parse(originalDate)) ? new Date(originalDate).toISOString() : new Date().toISOString();
  const db = await database();
  const saved = await db.exec(
    "INSERT IGNORE INTO feedback (name, company, message, rating, date) VALUES (?, ?, ?, ?, ?)",
    [name, company, message, rating, date],
  );
  return Boolean(saved.changes);
}
