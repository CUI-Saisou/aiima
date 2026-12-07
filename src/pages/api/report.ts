import type { APIRoute } from "astro";
import { reportOutage } from "../../lib/db";
import { ipHash, json } from "../../lib/security";
import { SERVICES } from "../../lib/static";

export const POST: APIRoute = async ({ request }) => {
  const { service } = (await request.json().catch(() => ({}))) as { service?: string };
  if (!SERVICES.some((s) => s.id === service)) return json({ error: "bad service" }, 400);
  const ok = await reportOutage(service!, await ipHash(request));
  return json({ ok, message: ok ? "報告を受け付けました。" : "30分以内に同じ報告を受け付け済みです。" });
};
