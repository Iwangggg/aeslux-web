import type { APIRoute } from "astro";
import { saveAdminTheme, themeCookie } from "../../../lib/admin-preferences";

export const POST: APIRoute = async ({ cookies, request, session, url }) => {
  const theme = (await request.formData()).get("theme");
  if (theme !== "light" && theme !== "dark") return new Response(null, { status: 400 });
  await saveAdminTheme(await session?.get("admin"), theme);
  cookies.set(themeCookie, theme, {
    path: "/", httpOnly: true, sameSite: "lax", secure: url.protocol === "https:", maxAge: 365 * 86_400,
  });
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
};
