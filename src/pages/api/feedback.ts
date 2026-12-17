import type { APIRoute } from "astro";
import { ProductError } from "../../lib/products";
import { latestReviews, saveReview } from "../../lib/reviews";

export const GET: APIRoute = async ({ session }) => {
  if (!(await session?.get("admin"))) return Response.json({ error: "Silakan masuk kembali sebagai admin." }, { status: 401 });
  return Response.json(await latestReviews(), { headers: { "Cache-Control": "no-store" } });
};

export const POST: APIRoute = async ({ request, session }) => {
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
