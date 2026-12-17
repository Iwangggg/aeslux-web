import type { APIRoute } from "astro";
import { randomBytes } from "node:crypto";
import { CodeChallengeMethod } from "google-auth-library";
import { googleClient, type GoogleLogin } from "../../../lib/google-auth";
import { adminHome } from "../../../lib/save-navigation";

export const GET: APIRoute = async ({ site, session, redirect }) => {
  const google = googleClient(site);
  if (!google || !session) return redirect("/login");
  if (await session.get("admin")) return redirect(adminHome);

  const { codeVerifier, codeChallenge } = await google.oauth.generateCodeVerifierAsync();
  const login: GoogleLogin = {
    state: randomBytes(32).toString("base64url"),
    nonce: randomBytes(32).toString("base64url"),
    codeVerifier,
    expiresAt: Date.now() + 10 * 60 * 1000,
  };
  session.set("googleLogin", login);

  const authorization = new URL(google.oauth.generateAuthUrl({
    scope: ["openid", "email"],
    state: login.state,
    prompt: "select_account",
    code_challenge_method: CodeChallengeMethod.S256,
    code_challenge: codeChallenge,
  }));
  authorization.searchParams.set("nonce", login.nonce);
  return redirect(authorization.href);
};
