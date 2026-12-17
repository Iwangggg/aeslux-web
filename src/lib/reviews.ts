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

export function latestReviews() {
  return database().prepare("SELECT name, company, message, rating, date FROM feedback ORDER BY date DESC, id DESC LIMIT 5").all();
}

export function adminReviews(requestedPage: number) {
  const db = database();
  const pageSize = 10;
  const count = Number(db.prepare("SELECT COUNT(*) AS count FROM feedback").get()?.count ?? 0);
  const pageCount = Math.max(1, Math.ceil(count / pageSize));
  const page = Number.isSafeInteger(requestedPage) ? Math.min(Math.max(1, requestedPage), pageCount) : 1;
  const entries = db.prepare("SELECT id, name, company, message, rating, date FROM feedback ORDER BY date DESC, id DESC LIMIT ? OFFSET ?")
    .all(pageSize, (page - 1) * pageSize) as unknown as Review[];
  return { entries, page, pageCount };
}

export function deleteReview(form: FormData) {
  const id = Number(form.get("reviewId"));
  const date = form.get("reviewDate");
  if (!Number.isSafeInteger(id) || id < 1 || typeof date !== "string" || date.length > 32 || !Number.isFinite(Date.parse(date))) {
    throw new ProductError("Ulasan tidak valid. Muat ulang halaman dan coba lagi.");
  }
  return Boolean(database().prepare("DELETE FROM feedback WHERE id = ? AND date = ?").run(id, date).changes);
}

export function saveReview(form: FormData, originalDate?: string) {
  const name = String(form.get("name") ?? "").trim();
  const company = String(form.get("company") ?? "").trim();
  const message = String(form.get("message") ?? "").trim();
  const rating = Number(form.get("rating"));
  if (!name || name.length > 100 || company.length > 120 || !message || message.length > 2000 || ![1, 2, 3, 4, 5].includes(rating)) {
    throw new ProductError("Isi nama, penilaian, dan ulasan sesuai batas pada formulir.");
  }
  const date = originalDate && Number.isFinite(Date.parse(originalDate)) ? new Date(originalDate).toISOString() : new Date().toISOString();
  const saved = database().prepare("INSERT INTO feedback (name, company, message, rating, date) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING")
    .run(name, company, message, rating, date);
  return Boolean(saved.changes);
}
