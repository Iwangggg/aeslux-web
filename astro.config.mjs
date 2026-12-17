// @ts-check
import { fileURLToPath } from "node:url";
import node from "@astrojs/node";
import { defineConfig } from "astro/config";

import { adminSessionTtlSeconds } from "./src/lib/session-config.ts";

const site = process.env.AESLUX_SITE_URL ? new URL(process.env.AESLUX_SITE_URL) : undefined;
const projectFile = (path) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  output: "server",
  adapter: node({ mode: "standalone", bodySizeLimit: 6 * 1024 * 1024 }),
  site: site?.href,
  security: {
    allowedDomains: [
      { hostname: "localhost" },
      { hostname: "127.0.0.1" },
      ...(site ? [{ hostname: site.hostname, protocol: site.protocol.slice(0, -1) }] : []),
    ],
  },
  session: {
    driver: { entrypoint: projectFile("./src/lib/mariadb-session.ts") },
    ttl: adminSessionTtlSeconds,
    cookie: {
      secure: site ? site.protocol === "https:" : process.env.NODE_ENV === "production",
    },
  },
  devToolbar: { enabled: false },
});
