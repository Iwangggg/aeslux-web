import type { APIRoute } from "astro";
import { orderNumber } from "../../../lib/orders";
import { getOrderProof } from "../../../lib/order-proof";

export const GET: APIRoute = async ({ url }) => {
  const id = url.searchParams.get("id") ?? "";
  if (!/^[a-f\d-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const proof = await getOrderProof(id);
  if (!proof) return new Response(null, { status: 404 });
  const extension = proof.mime === "image/jpeg" ? "jpg" : proof.mime.split("/")[1];
  return new Response(new Uint8Array(proof.bytes), {
    headers: {
      "Content-Type": proof.mime,
      "Content-Disposition": `${url.searchParams.get("tampil") === "1" ? "inline" : "attachment"}; filename="Bukti-${orderNumber(id)}.${extension}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
};
