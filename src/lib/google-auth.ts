import { OAuth2Client } from "google-auth-library";

export interface GoogleLogin {
  state: string;
  nonce: string;
  codeVerifier: string;
  expiresAt: number;
}

export function googleClient(site: URL | undefined) {
  const clientId = process.env.AESLUX_GOOGLE_CLIENT_ID;
  const clientSecret = process.env.AESLUX_GOOGLE_CLIENT_SECRET;
  if (!site || !clientId || !clientSecret) return;
  return {
    clientId,
    oauth: new OAuth2Client({
      clientId, clientSecret,
      redirectUri: new URL("/auth/google/callback", site).href,
    }),
  };
}
