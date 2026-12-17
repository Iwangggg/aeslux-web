import { catalogTransaction, database } from "#aeslux-database";
import { findOrder } from "./orders";
import { maxPhotoBytes } from "./photo-limits";
import { imageMime, ProductError } from "./products";

export async function saveOrderProof(id: string, file: FormDataEntryValue | null) {
  if (!(file instanceof File) || !file.size) throw new ProductError("Pilih gambar bukti pembayaran.");
  if (file.size > maxPhotoBytes) throw new ProductError("Ukuran bukti pembayaran maksimal 3 MB.", 413);
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = imageMime(bytes);
  if (!mime) throw new ProductError("Pilih gambar JPG, PNG, atau WebP.");
  await catalogTransaction(async (db) => {
    const order = await findOrder(id, db);
    if (!order) throw new ProductError("Pesanan tidak ditemukan.", 404);
    if (order.status === "cancelled" || order.received_at) throw new ProductError("Pesanan sudah selesai atau dibatalkan.", 409);
    await db.exec(
      `INSERT INTO order_proofs (order_id, bytes, mime, saved_at) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE bytes = VALUES(bytes), mime = VALUES(mime), saved_at = VALUES(saved_at)`,
      [id, bytes, mime, new Date().toISOString()],
    );
  });
}

export async function getOrderProof(id: string) {
  const db = await database();
  return await db.get<{ bytes: Uint8Array; mime: string }>("SELECT bytes, mime FROM order_proofs WHERE order_id = ?", [id]);
}
