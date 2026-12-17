import { defineMiddleware } from "astro:middleware";
import { randomUUID } from "node:crypto";
import { adminLanguage } from "./lib/admin-language";
import { preferredAdminLanguage } from "./lib/admin-preferences";
import { publicAdminDemo } from "./lib/admin-auth";
import { withDemoDatabase } from "#aeslux-database";

const storePages = new Set(["/", "/katalog", "/kontak", "/tentang", "/bantuan"]);
const demoPaths = new Set([...storePages, "/api/products", "/api/order-request", "/api/admin/products", "/api/contact", "/api/feedback"]);

export const onRequest = defineMiddleware(async ({ url, session, cookies, locals, redirect }, next) => {
  const admin = url.pathname === "/admin" || url.pathname.startsWith("/admin/");
  const path = url.pathname.replace(/\/$/, "") || "/";
  const storePage = storePages.has(path);
  const demoRoute = publicAdminDemo && (admin || demoPaths.has(path) || path.startsWith("/api/photos/"));
  const isAdmin = (admin || storePage || path.startsWith("/api/admin/") || demoRoute) && await session?.get("admin");
  const demo = demoRoute && !isAdmin && await session?.get("adminDemo");
  if (admin && !isAdmin && !demo) return redirect("/login");

  if (admin || storePage || path === "/login" || path === "/daftar" || path.startsWith("/api/admin/")) {
    locals.adminLanguage = (isAdmin ? preferredAdminLanguage(isAdmin) : undefined)
      ?? adminLanguage(cookies.get("aeslux-admin-language")?.value);
  }

  let response: Response;
  if (demo) {
    const demoId = typeof demo === "string" ? demo : randomUUID();
    if (demo !== demoId) session?.set("adminDemo", demoId);
    response = await withDemoDatabase(demoId, () => next());
  } else {
    response = await next();
  }

  if (storePage) response.headers.append("Vary", "Cookie");
  const privatePage = demo || admin || ["/login", "/logout", "/daftar"].includes(path) || path.startsWith("/auth/google");
  if (privatePage || (storePage && isAdmin)) {
    response.headers.set("Cache-Control", "private, no-store");
  }
  if (privatePage) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
});
