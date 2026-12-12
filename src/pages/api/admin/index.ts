import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { isAdmin, removeArticle } from "../../../lib/admin";

const back = (msg: string) => new Response(null, { status: 303, headers: { Location: `/admin?m=${encodeURIComponent(msg)}` } });

export const POST: APIRoute = async ({ request, locals }) => {
  if (!isAdmin(locals.user)) return new Response("Forbidden", { status: 403 });
  const f = await request.formData();
  const action = String(f.get("action") || "");
  const v = String(f.get("value") || "").trim().slice(0, 500);
  const db = env.DB;
  if (action === "remove" && v) {
    const n = await removeArticle(v);
    return back(n ? "記事を削除しました。今後も再取得されません。" : "該当する記事が見つかりませんでした。");
  }
  if (action === "block" && v.length >= 2) {
    await db.prepare("INSERT OR IGNORE INTO excluded_sources (pattern, note) VALUES (?, ?)").bind(v, String(f.get("note") || "").slice(0, 200)).run();
    const del = await db.prepare("DELETE FROM articles WHERE source LIKE ? OR url LIKE ?").bind(`%${v}%`, `%${v}%`).run();
    await db.batch([db.prepare("DELETE FROM inbox WHERE source LIKE ? OR url LIKE ?").bind(`%${v}%`, `%${v}%`), db.prepare("DELETE FROM hot_stories WHERE id NOT IN (SELECT id FROM articles)")]);
    return back(`「${v}」を除外しました（掲載済み ${del.meta.changes ?? 0} 件を削除）。`);
  }
  if (action === "unblock" && v) {
    await db.prepare("DELETE FROM excluded_sources WHERE pattern = ?").bind(v).run();
    return back(`「${v}」の除外を解除しました。`);
  }
  if (action === "done" && /^\d+$/.test(v)) {
    await db.prepare("UPDATE feedback SET done = 1 - done WHERE id = ?").bind(Number(v)).run();
    return back("更新しました。");
  }
  return back("入力内容を確認してください。");
};
