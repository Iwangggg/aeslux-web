import type { APIRoute } from "astro";

export const POST: APIRoute = async ({ session, cookies, redirect, url }) => {
  session?.destroy();
  cookies.set("aeslux-logout", "1", { path: "/login", maxAge: 60, httpOnly: true, sameSite: "lax", secure: url.protocol === "https:" });
  return redirect("/login", 303);
};
