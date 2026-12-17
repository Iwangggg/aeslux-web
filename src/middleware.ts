import { defineMiddleware } from "astro:middleware";
import { adminLanguage } from "./lib/admin-language";
import { preferredAdminLanguage } from "./lib/admin-preferences";

const storePages = new Set(["/", "/katalog", "/kontak", "/tentang", "/bantuan"]);

export const onRequest = defineMiddleware(async ({ request, url, session, cookies, locals, redirect }, next) => {
  const admin = url.pathname === "/admin" || url.pathname.startsWith("/admin/");
  const path = url.pathname.replace(/\/$/, "") || "/";
  const storePage = storePages.has(path);
  const isAdmin = (admin || storePage || path.startsWith("/api/admin/")) && await session?.get("admin");
  if (admin && !isAdmin) return redirect("/login");

  if (admin && isAdmin && request.method === "GET" && await session?.get("adminWelcome")) {
    session?.delete("adminWelcome");
    locals.adminWelcome = true;
  }

  if (admin || storePage || path === "/login" || path === "/daftar" || path.startsWith("/api/admin/")) {
    locals.adminLanguage = (isAdmin ? await preferredAdminLanguage(isAdmin) : undefined)
      ?? adminLanguage(cookies.get("aeslux-admin-language")?.value);
  }

  const response = await next();

  if (storePage) response.headers.append("Vary", "Cookie");
  const privatePage = admin || ["/login", "/logout", "/daftar"].includes(path) || path.startsWith("/auth/google");
  if (privatePage || (storePage && isAdmin)) {
    response.headers.set("Cache-Control", "private, no-store");
  }
  if (privatePage) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
});
