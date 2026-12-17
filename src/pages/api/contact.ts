import type { APIRoute } from "astro";
import { getContact, mapsHref, saveContact } from "../../lib/site-contact";
import { inDemoDatabase } from "#aeslux-database";

const headers = { "Cache-Control": "no-store" };

export const GET: APIRoute = async () => {
  const contact = await getContact();
  return Response.json({ ...contact, directionsUrl: mapsHref(contact) }, { headers });
};

export const POST: APIRoute = async ({ request, session }) => {
  if (!inDemoDatabase() && !(await session?.get("admin"))) {
    return Response.json({ error: "Silakan masuk kembali sebagai admin." }, { status: 401, headers });
  }
  const error = await saveContact(await request.formData());
  if (error) return Response.json({ error }, { status: 400, headers });
  return Response.json({ saved: true }, { headers });
};
