import { env } from "cloudflare:workers";
import { memo } from "./memo";

export type Article = {
  id: string; date: string; time: string; source: string; handle: string | null; category: string; score: number;
  first_party: number; also_count: number; url: string | null; tags: string[]; title: string; summary: string; why: string;
};
export type Hot = { id: string; rank: number; heat: number; trend: number; badge: string | null; sources: number; participants: number; related: string[]; title: string; summary: string; updated_at: string };
export type Model = { category: string; rank: number; name: string; org: string; license: string; rating: number; votes: number; published: string };
export type Tool = {
  id: string; sort: number; name: string; org: string; hq: string; made_in_japan: number; use_case: string; status: string; platforms: string;
  lang: string; price: string; how: string; news_date: string; news_text: string; news_source: string; news_url: string;
  amount_usd: number | null; amount_label: string | null; round: string | null;
};

const db = () => env.DB;
const parse = (r: any): Article => ({ ...r, tags: JSON.parse(r.tags || "[]") });

type ListOpts = { minScore?: number; cat?: string; q?: string; topic?: string; ids?: string[]; date?: string; from?: string; to?: string; limit?: number; order?: "time" | "score" };
export function listArticles(o: ListOpts = {}) {
  // Lists by id are personal (saved articles), so they skip the shared cache.
  return o.ids ? queryArticles(o) : memo("a:" + JSON.stringify(o), () => queryArticles(o));
}
async function queryArticles(o: ListOpts) {
  const where: string[] = [];
  const args: unknown[] = [];
  if (o.minScore) { where.push("score >= ?"); args.push(o.minScore); }
  if (o.cat === "fp") where.push("first_party = 1");
  else if (o.cat === "jp") where.push("domestic = 1");
  else if (o.cat) { where.push("category = ?"); args.push(o.cat); }
  if (o.q) { where.push("(title LIKE ? OR summary LIKE ? OR source LIKE ?)"); const like = `%${o.q.replace(/[%_]/g, "")}%`; args.push(like, like, like); }
  if (o.topic) { where.push("EXISTS (SELECT 1 FROM json_each(articles.tags) WHERE value = ?)"); args.push(o.topic); }
  if (o.ids) { if (!o.ids.length) return []; where.push(`id IN (${o.ids.map(() => "?").join(",")})`); args.push(...o.ids); }
  if (o.date) { where.push("date = ?"); args.push(o.date); }
  if (o.from) { where.push("date >= ?"); args.push(o.from); }
  if (o.to) { where.push("date <= ?"); args.push(o.to); }
  const order = o.order === "score" ? "score DESC, date DESC" : "date DESC, time DESC";
  const sql = `SELECT * FROM articles ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY ${order} LIMIT ?`;
  args.push(Math.min(o.limit ?? 100, 200));
  const { results } = await db().prepare(sql).bind(...args).all();
  return results.map(parse);
}
export function getArticle(id: string) {
  return memo("i:" + id, async () => {
  const r = await db().prepare("SELECT * FROM articles WHERE id = ?").bind(id).first();
  return r ? parse(r) : null;
  });
}
export function issueDates() {
  return memo("dates", async () => {
  const { results } = await db().prepare("SELECT date, COUNT(*) n FROM articles GROUP BY date HAVING n >= 2 ORDER BY date DESC LIMIT 60").all<{ date: string; n: number }>();
  return results.map((r) => r.date);
  });
}
export function topicCounts() {
  return memo("topics", async () => {
  const { results } = await db().prepare("SELECT j.value topic, COUNT(*) n, MAX(a.date || ' ' || a.time) last FROM articles a, json_each(a.tags) j GROUP BY j.value").all<{ topic: string; n: number; last: string }>();
  return Object.fromEntries(results.map((r) => [r.topic, r]));
  });
}
export function listHot(limit = 10) {
  return memo("hot:" + limit, async () => {
  const { results } = await db().prepare("SELECT * FROM hot_stories ORDER BY rank LIMIT ?").bind(limit).all();
  return results.map((r: any) => ({ ...r, related: JSON.parse(r.related || "[]") })) as Hot[];
  });
}
export function getHot(id: string) {
  return memo("h:" + id, async () => {
  const r: any = await db().prepare("SELECT * FROM hot_stories WHERE id = ?").bind(id).first();
  return r ? ({ ...r, related: JSON.parse(r.related || "[]") } as Hot) : null;
  });
}
export function listModels(category = "overall") {
  return memo("models:" + category, async () => {
  const { results } = await db().prepare("SELECT * FROM models WHERE category = ? ORDER BY rank, rating DESC").bind(category).all<Model>();
  return results;
  });
}
export function issueIntro(kind: string, key?: string) {
  return memo(`issue:${kind}:${key ?? ""}`, async () => {
    const q = key
      ? db().prepare("SELECT key, intro FROM issues WHERE kind = ? AND key = ?").bind(kind, key)
      : db().prepare("SELECT key, intro FROM issues WHERE kind = ? ORDER BY key DESC LIMIT 1").bind(kind);
    return (await q.first<{ key: string; intro: string }>()) ?? null;
  });
}
export function listMentions(articleId: string) {
  return memo("m:" + articleId, async () => {
    const { results } = await db().prepare("SELECT source, url, title FROM mentions WHERE article_id = ? ORDER BY at LIMIT 30").bind(articleId).all<{ source: string; url: string; title: string }>();
    return results;
  });
}
export function officialStatus() {
  return memo("official", async () => {
    const { results } = await db().prepare("SELECT service, indicator, description, checked_at FROM status_official").all<{ service: string; indicator: string; description: string; checked_at: string }>();
    return Object.fromEntries(results.map((r) => [r.service, r]));
  });
}
export function listPlans() {
  return memo("plans", async () => (await db().prepare("SELECT * FROM plans ORDER BY sort").all<{ name: string; org: string; free: string; plan: string; price: string; good: string; note_url: string | null; updated_at: string | null }>()).results);
}
export function listJpServices() {
  return memo("jpsvc", async () => (await db().prepare("SELECT * FROM jp_services ORDER BY added_at DESC LIMIT 12").all<{ name: string; org: string; started: string; descr: string; url: string | null }>()).results);
}
export function feedStates() {
  return memo("feeds", async () => {
    const { results } = await db().prepare("SELECT * FROM feed_state").all<{ id: string; ok_at: string | null; err_at: string | null; err: string | null; last_new: number }>();
    return Object.fromEntries(results.map((r) => [r.id, r]));
  });
}
export function lastUpdate() {
  return memo("last", async () => (await db().prepare("SELECT MAX(created_at) t FROM articles WHERE auto = 1").first<{ t: string | null }>())?.t ?? null);
}
export function listTools() {
  return memo("tools", async () => {
  const { results } = await db().prepare("SELECT * FROM tools ORDER BY sort").all<Tool>();
  return results;
  });
}

// ---- member data
export async function userSets(userId?: string | null) {
  if (!userId) return { stars: new Set<string>(), reads: new Set<string>(), follows: new Set<string>() };
  const [s, r, f] = await db().batch([
    db().prepare("SELECT article_id v FROM stars WHERE user_id = ?").bind(userId),
    db().prepare("SELECT article_id v FROM reads WHERE user_id = ? ORDER BY created_at DESC LIMIT 2000").bind(userId),
    db().prepare("SELECT topic v FROM follows WHERE user_id = ?").bind(userId),
  ]);
  const set = (x: any) => new Set<string>((x.results as { v: string }[]).map((r) => r.v));
  return { stars: set(s), reads: set(r), follows: set(f) };
}
export async function toggle(table: "stars" | "follows", userId: string, key: string) {
  const col = table === "stars" ? "article_id" : "topic";
  const del = await db().prepare(`DELETE FROM ${table} WHERE user_id = ? AND ${col} = ?`).bind(userId, key).run();
  if (del.meta.changes > 0) return false;
  await db().prepare(`INSERT INTO ${table} (user_id, ${col}) VALUES (?, ?)`).bind(userId, key).run();
  return true;
}
export async function markRead(userId: string, articleId: string) {
  await db().prepare("INSERT OR IGNORE INTO reads (user_id, article_id) VALUES (?, ?)").bind(userId, articleId).run();
}
/** At most 5 messages per hour from one (hashed) IP. */
export async function feedbackAllowed(ipHash: string) {
  const r = await db().prepare("SELECT COUNT(*) n FROM feedback WHERE ip_hash = ? AND created_at > datetime('now','-1 hour')").bind(ipHash).first<{ n: number }>();
  return (r?.n ?? 0) < 5;
}
export async function addFeedback(f: { userId?: string | null; kind: string; body: string; email?: string | null; ipHash: string }) {
  await db().prepare("INSERT INTO feedback (user_id, kind, body, email, ip_hash) VALUES (?, ?, ?, ?, ?)").bind(f.userId ?? null, f.kind, f.body, f.email ?? null, f.ipHash).run();
}
export async function reportOutage(service: string, ipHash: string) {
  const recent = await db().prepare("SELECT 1 FROM status_reports WHERE service = ? AND ip_hash = ? AND created_at > datetime('now','-30 minutes')").bind(service, ipHash).first();
  if (recent) return false;
  await db().prepare("INSERT INTO status_reports (service, ip_hash) VALUES (?, ?)").bind(service, ipHash).run();
  return true;
}
export async function outageCounts() {
  const { results } = await db().prepare(
    "SELECT service, SUM(created_at > datetime('now','-60 minutes')) h1, COUNT(*) h24, strftime('%H', created_at, '+9 hours') hr FROM status_reports WHERE created_at > datetime('now','-24 hours') GROUP BY service, hr"
  ).all<{ service: string; h1: number; h24: number; hr: string }>();
  const out: Record<string, { h1: number; h24: number; hours: Record<string, number> }> = {};
  for (const r of results) {
    const o = (out[r.service] ??= { h1: 0, h24: 0, hours: {} });
    o.h1 += r.h1; o.h24 += r.h24; o.hours[r.hr] = r.h24;
  }
  return out;
}
