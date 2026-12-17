import type { APIRoute } from "astro";
import { incomingOrders } from "../../../lib/orders";

export const GET: APIRoute = async () => Response.json(await incomingOrders(), { headers: { "Cache-Control": "private, no-store" } });
