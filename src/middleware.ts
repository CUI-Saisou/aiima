import { defineMiddleware } from "astro:middleware";
import { getAuth } from "./lib/auth";
import { ensureMigrated } from "./lib/migrate";
import { env } from "cloudflare:workers";

/** Pages that look the same for every anonymous visitor and may be cached at the edge for a short time. */
const PUBLIC_CACHEABLE = /^\/(|all|hot|story\/[\w-]+|daily(\/[\d-]+)?|weekly|monthly|tools|rank|status|plans|topics(\/[\w-]+)?|item\/[\w-]+|about|changelog|privacy|terms|more)$/;
const EDGE_TTL = 120; // seconds
const PRIVATE_PREFIX = /^\/(me|starred|account|login|signup|forgot|reset-password|feedback|admin|takedown)(\/|$)/;

declare const __BUILD_ID__: string;
const cacheKey = (u: URL) => { const k = new URL(u); k.searchParams.set("__v", __BUILD_ID__); return new Request(k.toString(), { method: "GET" }); };

const hasSessionCookie = (req: Request) => /session_token=/.test(req.headers.get("cookie") || "");

function harden(res: Response, https: boolean) {
  const h = res.headers;
  h.set("X-Content-Type-Options", "nosniff");
  h.set("X-Frame-Options", "DENY");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  if (https) h.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  return res;
}

export const onRequest = defineMiddleware(async (ctx, next) => {
  const { request, url } = ctx;
  const https = url.protocol === "https:";
  const path = url.pathname.replace(/\/$/, "") || "/";
  ctx.locals.user = null;

  // One public address: send *.workers.dev and www. visitors to the canonical origin (e.g. https://aiima.jp).
  const canonical = env.BETTER_AUTH_URL ? new URL(env.BETTER_AUTH_URL) : null;
  if (canonical && url.host !== canonical.host && (url.hostname.endsWith(".workers.dev") || url.hostname === `www.${canonical.hostname}`)) {
    return new Response(null, { status: 301, headers: { Location: canonical.origin + url.pathname + url.search, "Cache-Control": "public, max-age=3600" } });
  }

  await ensureMigrated();

  // Better Auth handles its own CSRF/origin checks.
  if (path.startsWith("/api/auth")) return harden(await next(), https);

  // Same-origin check for our JSON APIs (Astro's checkOrigin only covers form posts).
  if (path.startsWith("/api/") && request.method !== "GET") {
    const origin = request.headers.get("origin");
    if (!origin || origin !== url.origin) return new Response("Forbidden", { status: 403 });
  }

  const loggedIn = hasSessionCookie(request);
  if (loggedIn) {
    try {
      const s = await (await getAuth()).api.getSession({ headers: request.headers });
      if (s?.user) ctx.locals.user = s.user as SessionUser;
    } catch (e) {
      console.error("[session]", e);
    }
  }

  // Edge cache for anonymous visitors on public pages: keeps D1 load flat when traffic spikes.
  const cacheable = request.method === "GET" && !ctx.locals.user && PUBLIC_CACHEABLE.test(path) && typeof caches !== "undefined";
  const cache = cacheable ? (caches as any).default as Cache : null;
  if (cache) {
    const hit = await cache.match(cacheKey(url));
    if (hit) return harden(new Response(hit.body, hit), https);
  }

  const res = await next();

  if (PRIVATE_PREFIX.test(path) || ctx.locals.user) {
    res.headers.set("Cache-Control", "private, no-store");
  } else if (cache && res.status === 200 && !res.headers.has("Set-Cookie")) {
    res.headers.set("Cache-Control", "public, max-age=0, must-revalidate");
    const copy = res.clone();
    const stored = new Response(copy.body, copy);
    stored.headers.set("Cache-Control", `public, max-age=${EDGE_TTL}`);
    ctx.locals.cfContext?.waitUntil(cache.put(cacheKey(url), stored));
  }
  return harden(res, https);
});
