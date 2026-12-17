import { catalogTransaction, database } from "#aeslux-database";
import { findOrder } from "./orders";
import { imageMime, ProductError } from "./products";

import { maxPhotoBytes } from "./photo-limits";

export async function saveOrderProof(id: string, file: FormDataEntryValue | null) {
  if (!(file instanceof File) || !file.size) throw new ProductError("Pilih gambar bukti pembayaran.");
  if (file.size > maxPhotoBytes) throw new ProductError("Ukuran bukti pembayaran maksimal 3 MB.", 413);
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = imageMime(bytes);
  if (!mime) throw new ProductError("Pilih gambar JPG, PNG, atau WebP.");
  catalogTransaction((db) => {
    const order = findOrder(id, db);
    if (!order) throw new ProductError("Pesanan tidak ditemukan.", 404);
    if (order.status === "cancelled" || order.received_at) throw new ProductError("Pesanan sudah selesai atau dibatalkan.", 409);
    db.prepare(`INSERT INTO order_proofs VALUES (?, ?, ?, ?)
      ON CONFLICT(order_id) DO UPDATE SET bytes = excluded.bytes, mime = excluded.mime, saved_at = excluded.saved_at`)
      .run(id, bytes, mime, new Date().toISOString());
  });
}

export function getOrderProof(id: string) {
  return database().prepare("SELECT bytes, mime FROM order_proofs WHERE order_id = ?").get(id) as
    { bytes: Uint8Array; mime: string } | undefined;
}
