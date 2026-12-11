import { env } from "cloudflare:workers";

const db = () => env.DB;
export const MODEL_CATS: Record<string, string> = { overall: "総合", japanese: "日本語", coding: "コーディング", creative_writing: "文章作成" };
const TOP = 30;

const url = (cat: string) =>
  `https://datasets-server.huggingface.co/filter?dataset=lmarena-ai/leaderboard-dataset&config=text&split=latest&where=${encodeURIComponent(`"category"='${cat}'`)}&orderby=${encodeURIComponent('"rank"')}&length=${TOP}`;

/**
 * LMArena text leaderboard (CC BY 4.0): votes from real people comparing answers side by side.
 * The API is slow, so each run refreshes only the category that is most out of date.
 */
export async function modelsTick() {
  const { results: st } = await db().prepare("SELECT key, at FROM job_state WHERE key LIKE 'model:%'").all<{ key: string; at: string }>();
  const last = Object.fromEntries(st.map((r) => [r.key.slice(6), Date.parse(r.at.replace(" ", "T") + "Z")]));
  const c = Object.keys(MODEL_CATS).filter((k) => !last[k] || Date.now() - last[k] > 20 * 3600e3).sort((a, b) => (last[a] || 0) - (last[b] || 0))[0];
  if (!c) return false;
  await db().prepare("INSERT INTO job_state (key, value, at) VALUES (?, 'try', datetime('now', '-19 hours')) ON CONFLICT(key) DO UPDATE SET value = 'try', at = datetime('now', '-19 hours')").bind("model:" + c).run();
  let rows: any[] = [];
  try {
    const r = await fetch(url(c), { signal: AbortSignal.timeout(180000), headers: { "user-agent": "AIimaBot/1.0 (+https://aiima.jp/about)" } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j: any = await r.json();
    rows = (j.rows || []).map((x: any) => x.row).filter((x: any) => x?.model_name && Number.isFinite(x.rating));
  } catch (e) {
    console.error("[models]", c, (e as Error).message);
  }
  if (rows.length < 5) return false; // keep the previous table rather than show a broken one
  await db().batch([
    db().prepare("DELETE FROM models WHERE category = ?").bind(c),
    ...rows.map((x) => db().prepare("INSERT OR REPLACE INTO models (category, rank, name, org, license, rating, votes, published) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(c, Math.round(x.rank), String(x.model_name).slice(0, 80), String(x.organization || "").slice(0, 40), String(x.license || "").slice(0, 60), Math.round(x.rating * 10) / 10, Math.round(x.vote_count || 0), String(x.leaderboard_publish_date || "").slice(0, 10))),
    db().prepare("UPDATE job_state SET value = 'ok', at = datetime('now') WHERE key = ?").bind("model:" + c),
  ]);
  return c;
}
