import type { APIRoute } from "astro";
import { getAdminAvatar } from "../../../lib/admin-avatar";
import { getAdminProfile } from "../../../lib/admin-auth";

export const GET: APIRoute = async ({ session }) => {
  const profile = await getAdminProfile(await session?.get("admin"));
  const image = profile && await getAdminAvatar(profile.accountId);
  if (!image) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(image.bytes), {
    headers: {
      "Content-Type": image.mime,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
};
