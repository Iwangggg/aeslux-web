import type { APIRoute } from "astro";
import { listCategories } from "../../lib/categories";

export const GET: APIRoute = async ({ url }) =>
  Response.json(
    await listCategories({
      sort: url.searchParams.get("sort") ?? undefined,
      hideEmpty: url.searchParams.get("hideEmpty") === "1",
    }),
    { headers: { "Cache-Control": "no-store" } },
  );
