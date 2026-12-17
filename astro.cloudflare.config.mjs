// @ts-check
import { fileURLToPath } from "node:url";
import cloudflare from "@astrojs/cloudflare";
import { defineConfig } from "astro/config";

import { adminSessionTtlSeconds } from "./src/lib/session-config.ts";

const site = process.env.AESLUX_SITE_URL ? new URL(process.env.AESLUX_SITE_URL) : undefined;
const projectFile = (path) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  output: "server",
  outDir: "./dist-cloudflare",
  site: site?.href,
  adapter: cloudflare({ imageService: "passthrough" }),
  vite: {
    resolve: {
      alias: { "#aeslux-database": projectFile("./src/cloudflare/database.ts") },
    },
  },
  security: {
    allowedDomains: site ? [{ hostname: site.hostname, protocol: site.protocol.slice(0, -1) }] : [],
  },
  session: {
    driver: { entrypoint: projectFile("./src/cloudflare/session.ts") },
    ttl: adminSessionTtlSeconds,
    cookie: { secure: true },
  },
  devToolbar: { enabled: false },
});
