import { database } from "#aeslux-database";
import type { CatalogDatabase } from "./catalog-database";

export async function heroPhotoUrl() {
  const db = await database();
  return (await db.get("SELECT 1 FROM hero_photo_chunks WHERE part = 0"))
    ? "/api/photos/toko/pembuka" : "";
}

export async function getHeroPhoto() {
  const db = await database();
  const chunks = await db.query<{ mime: string; bytes: Uint8Array | ArrayBuffer }>(
    "SELECT mime, bytes FROM hero_photo_chunks ORDER BY part",
  );
  if (!chunks.length) return;
  const bytes = Buffer.concat(chunks.map((chunk) => (chunk.bytes instanceof ArrayBuffer ? new Uint8Array(chunk.bytes) : chunk.bytes)));
  return { mime: chunks[0].mime, bytes };
}

export async function replaceHeroPhoto(db: CatalogDatabase, photo?: { mime: string; bytes: Uint8Array }) {
  await db.exec("DELETE FROM hero_photo_chunks");
  if (!photo) return;
  const chunkSize = 500_000;
  for (let offset = 0; offset < photo.bytes.length; offset += chunkSize) {
    await db.exec(
      "INSERT INTO hero_photo_chunks (part, mime, bytes) VALUES (?, ?, ?)",
      [offset / chunkSize, photo.mime, Buffer.from(photo.bytes.subarray(offset, offset + chunkSize))],
    );
  }
}
