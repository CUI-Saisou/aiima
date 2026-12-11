import { env } from "cloudflare:workers";

const db = () => env.DB;
/** Official status endpoints that answer small JSON (Statuspage-compatible). */
const OFFICIAL: Record<string, string> = {
  chatgpt: "https://status.openai.com/api/v2/status.json",
  claude: "https://status.claude.com/api/v2/status.json",
  perplexity: "https://status.perplexity.com/api/v2/status.json",
};

export async function statusTick() {
  const got = await Promise.all(Object.entries(OFFICIAL).map(async ([id, u]) => {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(6000), headers: { "user-agent": "AIimaBot/1.0 (+https://aiima.jp/about)" } });
      if (!r.ok) return null;
      const j: any = await r.json();
      const ind = String(j?.status?.indicator || "none");
      return db().prepare("INSERT OR REPLACE INTO status_official (service, indicator, description, checked_at) VALUES (?, ?, ?, datetime('now'))").bind(id, ind, String(j?.status?.description || "").slice(0, 120));
    } catch {
      return null;
    }
  }));
  const stmts = got.filter(Boolean) as D1PreparedStatement[];
  if (stmts.length) await db().batch(stmts);
}
