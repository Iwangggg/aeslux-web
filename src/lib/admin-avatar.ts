import { database } from "#aeslux-database";
import { imageMime, ProductError } from "./products";

export const avatarUrl = "/admin/pengaturan/foto-profil";
import { maxPhotoBytes } from "./photo-limits";

export function hasAdminAvatar(accountId: string) {
  return Boolean(database().prepare("SELECT 1 FROM admin_avatars WHERE account_id = ?").get(accountId));
}

export function getAdminAvatar(accountId: string) {
  return database().prepare("SELECT mime, bytes FROM admin_avatars WHERE account_id = ?").get(accountId) as
    { mime: string; bytes: Uint8Array } | undefined;
}

export async function saveAdminAvatar(accountId: string, file: FormDataEntryValue | null) {
  if (!(file instanceof File) || !file.size) throw new ProductError("Pilih foto profil terlebih dahulu.");
  if (file.size > maxPhotoBytes) throw new ProductError("Ukuran foto profil maksimal 3 MB.", 413);
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = imageMime(bytes);
  if (!mime) throw new ProductError("Pilih gambar JPG, PNG, atau WebP.");
  database().prepare(`INSERT INTO admin_avatars (account_id, mime, bytes) VALUES (?, ?, ?)
    ON CONFLICT(account_id) DO UPDATE SET mime = excluded.mime, bytes = excluded.bytes`).run(accountId, mime, bytes);
}

export function removeAdminAvatar(accountId: string) {
  database().prepare("DELETE FROM admin_avatars WHERE account_id = ?").run(accountId);
}
