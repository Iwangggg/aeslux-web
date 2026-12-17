// @ts-check
import { resolve } from "node:path";
import node from "@astrojs/node";
import { defineConfig, sessionDrivers } from "astro/config";

import { adminSessionTtlSeconds } from "./src/lib/session-config.ts";

const site = process.env.AESLUX_SITE_URL ? new URL(process.env.AESLUX_SITE_URL) : undefined;
const dataDirectory = process.env.AESLUX_DATA_DIR;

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
    ...(dataDirectory ? { driver: sessionDrivers.fsLite({ base: resolve(dataDirectory, "sessions") }) } : {}),
    ttl: adminSessionTtlSeconds,
    cookie: { secure: site?.protocol === "https:" },
  },
  devToolbar: { enabled: false },
});
