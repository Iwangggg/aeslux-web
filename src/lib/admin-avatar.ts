import { database } from "#aeslux-database";
import { maxPhotoBytes } from "./photo-limits";
import { imageMime, ProductError } from "./products";

export const avatarUrl = "/admin/pengaturan/foto-profil";

export async function hasAdminAvatar(accountId: string) {
  const db = await database();
  return Boolean(await db.get("SELECT 1 FROM admin_avatars WHERE account_id = ?", [accountId]));
}

export async function getAdminAvatar(accountId: string) {
  const db = await database();
  return await db.get<{ mime: string; bytes: Uint8Array }>("SELECT mime, bytes FROM admin_avatars WHERE account_id = ?", [accountId]);
}

export async function saveAdminAvatar(accountId: string, file: FormDataEntryValue | null) {
  if (!(file instanceof File) || !file.size) throw new ProductError("Pilih foto profil terlebih dahulu.");
  if (file.size > maxPhotoBytes) throw new ProductError("Ukuran foto profil maksimal 3 MB.", 413);
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = imageMime(bytes);
  if (!mime) throw new ProductError("Pilih gambar JPG, PNG, atau WebP.");
  const db = await database();
  await db.exec(
    `INSERT INTO admin_avatars (account_id, mime, bytes) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE mime = VALUES(mime), bytes = VALUES(bytes)`,
    [accountId, mime, bytes],
  );
}

export async function removeAdminAvatar(accountId: string) {
  const db = await database();
  await db.exec("DELETE FROM admin_avatars WHERE account_id = ?", [accountId]);
}
