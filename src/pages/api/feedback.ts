import type { APIRoute } from "astro";
import { addFeedback } from "../../lib/db";
import { ipHash, json, verifyTurnstile } from "../../lib/security";
import { env } from "cloudflare:workers";

const KINDS = ["機能の要望", "情報源の追加", "内容の誤り", "その他"];

export const POST: APIRoute = async ({ request, locals }) => {
  const b = (await request.json().catch(() => ({}))) as { kind?: string; body?: string; email?: string; token?: string };
  const body = (b.body || "").trim();
  if (!KINDS.includes(b.kind || "") || body.length < 2 || body.length > 2000) return json({ error: "入力内容を確認してください。" }, 400);
  const email = (b.email || "").trim();
  if (email && (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return json({ error: "メールアドレスの形式が正しくありません。" }, 400);
  if (env.TURNSTILE_SECRET_KEY && !(await verifyTurnstile(b.token || null, request))) return json({ error: "ロボットでないことの確認に失敗しました。もう一度お試しください。" }, 400);
  await addFeedback({ userId: locals.user?.id, kind: b.kind!, body, email: email || null, ipHash: await ipHash(request) });
  return json({ ok: true });
};
