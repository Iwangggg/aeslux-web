import type { APIRoute } from "astro";
import { isAdminLanguage } from "../../../lib/languages";
import { saveAdminLanguage } from "../../../lib/admin-preferences";

const destinations = new Set(["/", "/katalog", "/tentang", "/kontak", "/bantuan", "/login", "/daftar", "/admin/pengaturan"]);

function isAllowedDestination(pathname: string) {
  return destinations.has(pathname) || pathname === "/admin" || pathname.startsWith("/admin/");
}

export const POST: APIRoute = async ({ cookies, request, url, session, redirect }) => {
  const form = await request.formData();
  const language = form.get("language");
  if (!isAdminLanguage(language)) return new Response(null, { status: 400 });
  const admin = await session?.get("admin");
  await saveAdminLanguage(admin, language);
  cookies.set("aeslux-admin-language", language, {
    path: "/", httpOnly: true, sameSite: "lax", secure: url.protocol === "https:", maxAge: 365 * 86_400,
  });
  const target = new URL(url.origin);
  const destination = String(form.get("returnTo") ?? "/");
  if (destination.startsWith("/") && destination.length < 1024) {
    try {
      const next = new URL(destination, url.origin);
      if (next.origin === url.origin && isAllowedDestination(next.pathname)) {
        target.pathname = next.pathname;
        target.search = next.search;
        if (next.pathname === "/admin/pengaturan") target.hash = "#bahasa";
      }
    } catch {
      // Keep the home page as the fallback for an invalid destination.
    }
  }
  return redirect(target.pathname + target.search + target.hash, 303);
};
