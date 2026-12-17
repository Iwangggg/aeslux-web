import type { APIRoute } from "astro";
import { demoAdmin, verifyAdmin } from "../../../lib/admin-auth";

const headers = { "Cache-Control": "no-store" };
export const GET: APIRoute = async ({ session }) => Response.json({
  admin: Boolean(await session?.get("admin")),
  demo: demoAdmin,
}, { headers });

export const POST: APIRoute = async ({ request, session }) => {
  const form = await request.formData();
  const username = String(form.get("username") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const admin = session && await verifyAdmin(username, password);
  if (!session || !admin) {
    return Response.json({ error: "Username atau kata sandi salah." }, { status: 401, headers });
  }
  await session.regenerate();
  session.set("admin", admin);
  return Response.json({ admin: true }, { headers });
};
