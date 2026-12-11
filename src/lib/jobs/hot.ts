import { env } from "cloudflare:workers";

const db = () => env.DB;

/**
 * Ranking of the last 48 hours. Heat grows with the number of outlets covering a story and with
 * its importance, and halves every 24 hours. No AI needed.
 */
export async function recomputeHot() {
  const since = new Date(Date.now() - 48 * 3600e3).toISOString();
  const { results } = await db().prepare(
    "SELECT id, title, summary, score, also_count, domestic, published_at FROM articles WHERE auto = 1 AND published_at >= ?"
  ).bind(since).all<{ id: string; title: string; summary: string; score: number; also_count: number; domestic: number; published_at: string }>();
  if (results.length < 5) return 0;

  const now = Date.now();
  const ranked = results
    .map((a) => {
      const age = (now - Date.parse(a.published_at)) / 3600e3;
      const heat = Math.round(((a.score - 40) * 2 + a.also_count * 25) * Math.pow(0.5, age / 24));
      return { ...a, age, heat };
    })
    .sort((a, b) => b.heat - a.heat)
    .slice(0, 10);

  const { results: prev } = await db().prepare("SELECT id, heat FROM hot_stories").all<{ id: string; heat: number }>();
  const before = Object.fromEntries(prev.map((p) => [p.id, p.heat]));
  const stamp = new Date(now + 9 * 3600e3).toISOString().slice(0, 16).replace("T", " ");

  const rows = ranked.map((a, i) => {
    const p = before[a.id];
    const trend = p ? Math.max(-99, Math.min(999, Math.round(((a.heat - p) / Math.max(1, p)) * 100))) : 100;
    const badge = p && trend >= 30 ? "急上昇" : !p && a.age < 6 ? "新着" : a.also_count >= 3 ? "拡散中" : a.domestic ? "国内" : null;
    return db().prepare(
      "INSERT INTO hot_stories (id, rank, heat, trend, badge, sources, participants, related, title, summary, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(a.id, i + 1, Math.max(1, a.heat), trend, badge, a.also_count + 1, a.also_count + 1, JSON.stringify([a.id]), a.title, a.summary, stamp);
  });
  await db().batch([db().prepare("DELETE FROM hot_stories"), ...rows]);
  return rows.length;
}
