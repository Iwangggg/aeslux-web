import type { APIRoute } from "astro";
import { incomingOrders } from "../../../lib/orders";

export const GET: APIRoute = () => Response.json(incomingOrders(), { headers: { "Cache-Control": "private, no-store" } });
