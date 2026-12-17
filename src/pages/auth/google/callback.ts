import type { APIRoute } from "astro";
import { linkGoogleAdmin } from "../../../lib/admin-auth";
import { googleClient, type GoogleLogin } from "../../../lib/google-auth";
import { adminHome } from "../../../lib/save-navigation";

export const GET: APIRoute = async ({ site, url, session, redirect }) => {
  const google = googleClient(site);
  if (!google || !session) return redirect("/login", 303);
  function retry(reason: "google-email" | "google-retry" = "google-retry") {
    session?.set("loginNotice", reason);
    return redirect("/login", 303);
  }
  const login = await session.get("googleLogin") as GoogleLogin | undefined;
  session.delete("googleLogin");
  const code = url.searchParams.get("code");
  if (!login || !code || login.expiresAt < Date.now() || url.searchParams.get("state") !== login.state) {
    return retry();
  }

  try {
    const { tokens } = await google.oauth.getToken({ code, codeVerifier: login.codeVerifier });
    if (!tokens.id_token) return retry();
    const ticket = await google.oauth.verifyIdToken({ idToken: tokens.id_token, audience: google.clientId });
    const profile = ticket.getPayload();
    if (!profile?.sub || profile.nonce !== login.nonce) return retry();
    if (!profile.email || !profile.email_verified) return retry("google-email");
    const googleOwnsEmail = profile.email.toLowerCase().endsWith("@gmail.com") || Boolean(profile.hd);
    const admin = await linkGoogleAdmin(profile.sub, profile.email, googleOwnsEmail);
    if (!admin) return retry("google-email");

    await session.regenerate();
    session.delete("adminDemo");
    session.set("admin", admin);
    session.set("adminWelcome", true);
    return redirect(adminHome, 303);
  } catch {
    return retry();
  }
};
