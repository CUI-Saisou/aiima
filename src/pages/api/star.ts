import type { APIRoute } from "astro";
import { toggle, getArticle } from "../../lib/db";
import { json } from "../../lib/security";

export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) return json({ error: "login" }, 401);
  const { id } = (await request.json().catch(() => ({}))) as { id?: string };
  if (typeof id !== "string" || !/^[\w-]{1,64}$/.test(id) || !(await getArticle(id))) return json({ error: "bad id" }, 400);
  return json({ on: await toggle("stars", locals.user.id, id) });
};
