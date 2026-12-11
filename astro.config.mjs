// @ts-check
import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";

export default defineConfig({
  output: "server",
  adapter: cloudflare({ imageService: "passthrough" }),
  session: false,
  // Build id is part of the edge-cache key, so a new deploy never serves HTML pointing at old asset files.
  vite: { define: { __BUILD_ID__: JSON.stringify(String(Date.now())) } },
  site: process.env.SITE_URL || "https://aiima.saisou6688.workers.dev",
  security: {
    checkOrigin: true,
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data: https:",
        "font-src 'self' https://fonts.gstatic.com",
        "connect-src 'self' https://challenges.cloudflare.com",
        "frame-src https://challenges.cloudflare.com",
        "form-action 'self' https://access.line.me https://accounts.google.com",
        "base-uri 'self'",
        "object-src 'none'",
      ],
      scriptDirective: { resources: ["'self'", "https://challenges.cloudflare.com"] },
      // Inline style attributes are used for chart bar widths; scripts stay hash-locked.
      styleDirective: { resources: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"] },
    },
  },
});
