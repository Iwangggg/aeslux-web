import type { APIRoute } from "astro";

export const GET: APIRoute = ({ site }) => {
  if (!site) return new Response(null, { status: 404 });
  const pages = ["/", "/katalog", "/tentang", "/kontak", "/bantuan"];
  const entries = pages.map((page) => "<url><loc>" + new URL(page, site) + "</loc></url>").join("");
  const xml = '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + entries + "</urlset>";
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
