import type { APIRoute } from "astro";
import { markRead } from "../../lib/db";
import { json } from "../../lib/security";

export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) return json({ ok: false });
  const { id } = (await request.json().catch(() => ({}))) as { id?: string };
  if (typeof id === "string" && /^[\w-]{1,64}$/.test(id)) await markRead(locals.user.id, id);
  return json({ ok: true });
};
