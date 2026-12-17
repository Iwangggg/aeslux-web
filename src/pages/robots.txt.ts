import type { APIRoute } from "astro";

export const GET: APIRoute = ({ site }) => {
  const rules = site
    ? "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /login\nSitemap: " + new URL("/sitemap.xml", site) + "\n"
    : "User-agent: *\nDisallow: /\n";
  return new Response(rules, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
