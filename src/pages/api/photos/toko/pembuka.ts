import type { APIRoute } from "astro";
import { getHeroPhoto } from "../../../../lib/hero-photo";

export const GET: APIRoute = async () => {
  const photo = await getHeroPhoto();
  if (!photo) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(photo.bytes, {
    headers: { "Content-Type": photo.mime, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache" },
  });
};
