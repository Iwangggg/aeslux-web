import { database } from "#aeslux-database";
import type { CatalogDatabase } from "./catalog-database";

export function heroPhotoUrl() {
  return database().prepare("SELECT 1 FROM hero_photo_chunks WHERE part = 0").get()
    ? "/api/photos/toko/pembuka" : "";
}

export function getHeroPhoto() {
  const chunks = database().prepare("SELECT mime, bytes FROM hero_photo_chunks ORDER BY part").all() as
    { mime: string; bytes: Uint8Array | ArrayBuffer }[];
  if (!chunks.length) return;
  const bytes = Buffer.concat(chunks.map(chunk => chunk.bytes instanceof ArrayBuffer ? new Uint8Array(chunk.bytes) : chunk.bytes));
  return { mime: chunks[0].mime, bytes };
}

export function replaceHeroPhoto(db: CatalogDatabase, photo?: { mime: string; bytes: Uint8Array }) {
  db.prepare("DELETE FROM hero_photo_chunks").run();
  if (!photo) return;
  const insert = db.prepare("INSERT INTO hero_photo_chunks VALUES (?, ?, ?)");
  const chunkSize = 500_000;
  for (let offset = 0; offset < photo.bytes.length; offset += chunkSize) {
    insert.run(offset / chunkSize, photo.mime, photo.bytes.subarray(offset, offset + chunkSize));
  }
}
