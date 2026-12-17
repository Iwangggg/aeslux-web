import type { APIRoute } from "astro";
import { AvailabilityError, createOrder, orderNumber } from "../../lib/orders";
import { ProductError } from "../../lib/products";
import { getContact, marketplaces, whatsappAdmins, whatsappHref } from "../../lib/site-contact";

const headers = { "Cache-Control": "no-store" };
const reply = (body: Record<string, unknown>, status = 200) => Response.json(body, { status, headers });

export const POST: APIRoute = async ({ request, url, clientAddress }) => {
  if (request.headers.get("origin") !== url.origin) return reply({ error: "Muat ulang katalog sebelum memesan." }, 403);
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))
    return reply({ error: "Format permintaan tidak valid." }, 415);
  const reader = request.body?.getReader();
  if (!reader) return reply({ error: "Isi data pesanan terlebih dahulu." }, 400);
  const decoder = new TextDecoder();
  let data = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 4096) {
      await reader.cancel();
      return reply({ error: "Data pesanan terlalu panjang." }, 413);
    }
    data += decoder.decode(value, { stream: true });
  }
  data += decoder.decode();
  const input = new URLSearchParams(data);
  const channel = input.get("channel");
  const contact = await getContact();
  const marketplace = marketplaces.find(({ label }) => label === channel);
  const store = marketplace ? contact[marketplace.key] : "";
  const recipient = whatsappAdmins.find(({ id }) => id === (input.get("recipient") ?? "1"));
  const phone = recipient && contact[recipient.key];
  if ((channel !== "WhatsApp" || !phone) && !store) return reply({ error: "Kanal ini belum tersedia." }, 400);

  const form = new FormData();
  for (const key of ["orderId", "reference", "channel", "product", "quantity"]) form.set(key, input.get(key) ?? "");
  try {
    const order = await createOrder(form, clientAddress);
    const item = order.items[0];
    const code = orderNumber(order.id);
    const followUp = store || whatsappHref(phone!,
      `Halo Aesluxindo, saya ingin melanjutkan pesanan ${code}: ${item.product_name} (${item.product_code}), ${item.quantity} unit.`);
    return reply({ code, until: order.until, followUp }, order.created ? 201 : 200);
  } catch (error) {
    if (error instanceof ProductError) return reply({
      error: error.message,
      ...(error instanceof AvailabilityError ? { available: error.available } : {}),
    }, error.status);
    throw error;
  }
};
