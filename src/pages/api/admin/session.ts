import type { APIRoute } from "astro";
import { demoAdmin, verifyAdmin } from "../../../lib/admin-auth";
import { checkRateLimit, clearRateLimit } from "../../../lib/rate-limit";

const headers = { "Cache-Control": "no-store" };
export const GET: APIRoute = async ({ session }) => Response.json({
  admin: Boolean(await session?.get("admin")),
  demo: demoAdmin,
}, { headers });

export const POST: APIRoute = async ({ request, session, clientAddress }) => {
  const form = await request.formData();
  const username = String(form.get("username") ?? "").trim();
  const limitKey = `login:${clientAddress}:${username.toLowerCase()}`;
  if (!checkRateLimit(limitKey)) {
    return Response.json(
      { error: "Terlalu banyak percobaan masuk. Coba lagi dalam 15 menit." },
      { status: 429, headers: { ...headers, "Retry-After": "900" } },
    );
  }
  const password = String(form.get("password") ?? "");
  const admin = session && await verifyAdmin(username, password);
  if (!session || !admin) {
    return Response.json({ error: "Username atau kata sandi salah." }, { status: 401, headers });
  }
  clearRateLimit(limitKey);
  await session.regenerate();
  session.set("admin", admin);
  return Response.json({ admin: true }, { headers });
};
