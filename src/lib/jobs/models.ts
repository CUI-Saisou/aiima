import { env } from "cloudflare:workers";

const db = () => env.DB;
export const MODEL_CATS: Record<string, string> = { overall: "総合", japanese: "日本語", coding: "コーディング", creative_writing: "文章作成" };
const TOP = 30;

const url = (cat: string) =>
  `https://datasets-server.huggingface.co/filter?dataset=lmarena-ai/leaderboard-dataset&config=text&split=latest&where=${encodeURIComponent(`"category"='${cat}'`)}&orderby=${encodeURIComponent('"rank"')}&length=${TOP}`;

/** LMArena text leaderboard (CC BY 4.0): votes from real people comparing answers side by side. Daily. */
export async function modelsTick() {
  const cats = Object.keys(MODEL_CATS);
  const got = await Promise.all(cats.map(async (c) => {
    try {
      const r = await fetch(url(c), { signal: AbortSignal.timeout(10000), headers: { "user-agent": "AIimaBot/1.0 (+https://aiima.jp/about)" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j: any = await r.json();
      return { c, rows: (j.rows || []).map((x: any) => x.row).filter((x: any) => x?.model_name && Number.isFinite(x.rating)) };
    } catch (e) {
      console.error("[models]", c, (e as Error).message);
      return { c, rows: [] as any[] };
    }
  }));
  const stmts = [];
  for (const { c, rows } of got) {
    if (rows.length < 5) continue; // keep yesterday's table rather than show a broken one
    stmts.push(db().prepare("DELETE FROM models WHERE category = ?").bind(c));
    for (const x of rows) {
      stmts.push(db().prepare("INSERT OR REPLACE INTO models (category, rank, name, org, license, rating, votes, published) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(c, Math.round(x.rank), String(x.model_name).slice(0, 80), String(x.organization || "").slice(0, 40), String(x.license || "").slice(0, 60), Math.round(x.rating * 10) / 10, Math.round(x.vote_count || 0), String(x.leaderboard_publish_date || "").slice(0, 10)));
    }
  }
  if (stmts.length) await db().batch(stmts);
  return stmts.length > 0;
}
