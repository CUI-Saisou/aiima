import type { APIRoute } from "astro";
import { addFeedback, feedbackAllowed } from "../../lib/db";
import { ipHash, json, verifyTurnstile } from "../../lib/security";
import { env } from "cloudflare:workers";
import { notifyOwner } from "../../lib/notify";

const KINDS = ["削除・訂正の依頼", "機能の要望", "情報源の追加", "内容の誤り", "その他"];

export const POST: APIRoute = async ({ request, locals }) => {
  const ctx = (locals as any).cfContext;
  const b = (await request.json().catch(() => ({}))) as { kind?: string; body?: string; email?: string; token?: string };
  const body = (b.body || "").trim();
  if (!KINDS.includes(b.kind || "") || body.length < 2 || body.length > 2000) return json({ error: "入力内容を確認してください。" }, 400);
  const email = (b.email || "").trim();
  if (email && (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return json({ error: "メールアドレスの形式が正しくありません。" }, 400);
  if (env.TURNSTILE_SECRET_KEY && !(await verifyTurnstile(b.token || null, request))) return json({ error: "ロボットでないことの確認に失敗しました。もう一度お試しください。" }, 400);
  const ip = await ipHash(request);
  if (!(await feedbackAllowed(ip))) return json({ error: "短時間に多数の送信がありました。しばらくしてからお試しください。" }, 429);
  await addFeedback({ userId: locals.user?.id, kind: b.kind!, body, email: email || null, ipHash: ip });
  const urgent = b.kind === "削除・訂正の依頼";
  const mail = notifyOwner(
    `${urgent ? "【要対応】" : ""}AIいま：${b.kind}が届きました`,
    `${b.kind}が届きました。${urgent ? "原則2営業日以内の対応をお約束しています。" : ""}\n\n${body}\n\n返信先：${email || "（記入なし）"}\n\n対応・削除はこちら：https://aiima.jp/admin`
  );
  if (ctx?.waitUntil) ctx.waitUntil(mail); else await mail;
  return json({ ok: true });
};
