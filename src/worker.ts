import { handle } from "@astrojs/cloudflare/handler";
import { runScheduled } from "./lib/jobs";

export default {
  fetch: handle,
  async scheduled(_controller, _env, ctx) {
    ctx.waitUntil(runScheduled());
  },
} satisfies ExportedHandler<Env>;
