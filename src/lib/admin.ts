import { env } from "cloudflare:workers";

/** Admins are listed by e-mail in ADMIN_EMAILS (comma separated) and must sign in with that account. */
export function isAdmin(user: { email?: string | null; emailVerified?: boolean } | null | undefined) {
  if (!user?.email) return false;
  const list = String((env as any).ADMIN_EMAILS || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  return list.includes(user.email.toLowerCase());
}

const db = () => env.DB;

/** Accepts an aiima.jp item/story URL, an article id, or the original article URL. */
export async function removeArticle(ref: string) {
  const r = ref.trim();
  const m = r.match(/\/(?:item|story)\/([\w-]+)/);
  const id = m ? m[1] : /^[\w-]{4,64}$/.test(r) ? r : null;
  const row = id
    ? await db().prepare("SELECT id, url FROM articles WHERE id = ?").bind(id).first<{ id: string; url: string | null }>()
    : await db().prepare("SELECT id, url FROM articles WHERE url = ?").bind(r).first<{ id: string; url: string | null }>();
  const stmts = [db().prepare("DELETE FROM mentions WHERE url = ?").bind(r)];
  if (row) {
    stmts.push(
      db().prepare("DELETE FROM articles WHERE id = ?").bind(row.id),
      db().prepare("DELETE FROM hot_stories WHERE id = ?").bind(row.id),
      db().prepare("DELETE FROM mentions WHERE article_id = ?").bind(row.id),
    );
    if (row.url) stmts.push(db().prepare("INSERT OR IGNORE INTO seen (url, at) VALUES (?, datetime('now', '+100 years'))").bind(row.url));
  }
  const res = await db().batch(stmts);
  return res.reduce((n, x) => n + (x.meta.changes ?? 0), 0);
}
