import type { APIRoute } from "astro";
import { toggle } from "../../lib/db";
import { json } from "../../lib/security";
import { TOPIC_NAME } from "../../lib/static";

export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) return json({ error: "login" }, 401);
  const { topic } = (await request.json().catch(() => ({}))) as { topic?: string };
  if (typeof topic !== "string" || !TOPIC_NAME[topic]) return json({ error: "bad topic" }, 400);
  return json({ on: await toggle("follows", locals.user.id, topic) });
};
