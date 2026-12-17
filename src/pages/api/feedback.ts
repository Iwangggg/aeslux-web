import type { APIRoute } from "astro";
import { ProductError } from "../../lib/products";
import { checkRateLimit } from "../../lib/rate-limit";
import { latestReviews, saveReview } from "../../lib/reviews";

export const GET: APIRoute = async ({ session }) => {
  if (!(await session?.get("admin"))) return Response.json({ error: "Silakan masuk kembali sebagai admin." }, { status: 401 });
  return Response.json(await latestReviews(), { headers: { "Cache-Control": "no-store" } });
};

export const POST: APIRoute = async ({ request, session, url, clientAddress }) => {
  if (request.headers.get("origin") !== url.origin) {
    return Response.json({ error: "Permintaan tidak valid." }, { status: 403 });
  }
  if (!checkRateLimit(`feedback:${clientAddress}`, 5, 10 * 60_000)) {
    return Response.json({ error: "Terlalu banyak kiriman ulasan. Coba lagi nanti." }, { status: 429, headers: { "Retry-After": "600" } });
  }
  try {
    const form = await request.formData();
    const original = String(form.get("originalDate") ?? "");
    if (original && !(await session?.get("admin"))) return Response.json({ error: "Silakan masuk kembali sebagai admin." }, { status: 401 });
    return Response.json({ saved: await saveReview(form, original || undefined) });
  } catch (error) {
    if (error instanceof ProductError) return Response.json({ error: error.message }, { status: error.status });
    return Response.json({ error: "Ulasan belum tersimpan. Silakan coba lagi." }, { status: 500 });
  }
};
