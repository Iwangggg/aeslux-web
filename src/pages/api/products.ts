import type { APIRoute } from "astro";
import { listProducts } from "../../lib/products";

export const GET: APIRoute = async ({ url }) => Response.json(await listProducts(url.searchParams.get("availability") === "1", url.searchParams.get("featured") === "1"), { headers: { "Cache-Control": "no-store" } });
