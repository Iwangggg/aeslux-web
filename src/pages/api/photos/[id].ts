import type { APIRoute } from "astro";
import { getProductPhoto } from "../../../lib/products";

export const GET: APIRoute = async ({ params }) => {
  const photo = params.id ? await getProductPhoto(params.id) : undefined;
  if (!photo) return new Response(null, { status: 404 });
  return new Response(Buffer.from(photo.bytes), {
    headers: { "Content-Type": photo.mime, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache" },
  });
};
