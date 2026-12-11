import { env } from "cloudflare:workers";
import { askJson, getState, setState } from "./ai";
import { shortId } from "./parse";
import { USES } from "../static";

const db = () => env.DB;
const ago = (h: number) => new Date(Date.now() - h * 3600e3).toISOString();

const TOOL_SYS = `あなたは日本のAIニュースサイト「AIいま」の「時短AI図鑑」の編集者です。読者は30〜50代の一般の社会人です。
各ニュースが「一般の人が仕事や暮らしの手間を減らすために使える、具体的なAIアプリ・サービス」の登場、大型アップデート、または資金調達の話かを判定してください。
開発者向けAPI、企業向けの基盤システム、AIモデルそのものの発表、半導体、規制の話は対象外です。
次の形のJSON配列だけを返してください:
[{"i":番号,"is_tool":true,"name":"製品名","org":"会社名","hq":"本社の国・都市（不明なら「不明」）","made_in_japan":false,"use_case":"${Object.keys(USES).join("|")}","status":"提供中|予約受付中|テスト中","platforms":"使える場所（例: iPhone・Android・Web）。不明なら「要確認」","lang":"日本語対応なら「日本語対応」、不明なら「要確認」","price":"分かれば料金、不明なら「要確認」","how":"何ができるかを1〜2文で","news_text":"このニュースの内容を1文で","amount_usd":資金調達額の米ドル換算（なければnull）,"amount_label":"例: 1,200万ドル（なければnull）","round":"例: シリーズA（なければnull）"}]
- ニュースに書かれていないことは書かず「要確認」にする。is_tool が false なら他は省略してよい。
- use_case は meeting=会議・議事録, voice=音声入力, research=調べもの・資料, desk=パソコン作業, life=暮らし・買い物, privacy=プライバシー重視 から最も近いもの。`;

/** Daily: find new consumer tools in recent product / startup news. */
export async function toolsTick() {
  const { results: arts } = await db().prepare(
    `SELECT id, date, source, url, title, summary FROM articles
     WHERE auto = 1 AND tool_checked = 0 AND published_at >= ? AND score >= 60
       AND (category = 'products' OR EXISTS (SELECT 1 FROM json_each(articles.tags) WHERE value = 'startup'))
     ORDER BY score DESC LIMIT 8`
  ).bind(ago(72)).all<{ id: string; date: string; source: string; url: string; title: string; summary: string }>();
  if (!arts.length) return false;
  const out = await askJson(TOOL_SYS, arts.map((a, i) => `[${i}] ${a.title}\n${a.summary}`).join("\n\n"), 2400);
  if (!Array.isArray(out)) return false;
  await db().batch(arts.map((a) => db().prepare("UPDATE articles SET tool_checked = 1 WHERE id = ?").bind(a.id)));

  const { results: existing } = await db().prepare("SELECT id, name, sort FROM tools").all<{ id: string; name: string; sort: number }>();
  const byName = new Map(existing.map((t) => [t.name.toLowerCase(), t]));
  let top = Math.min(0, ...existing.map((t) => t.sort));
  const stmts: D1PreparedStatement[] = [];
  for (const r of out) {
    const a = arts[Number(r?.i)];
    if (!a || !r.is_tool || !r.name || !r.how) continue;
    const name = String(r.name).slice(0, 40);
    const amount = Number(r.amount_usd) > 0 ? Number(r.amount_usd) : null;
    const old = byName.get(name.toLowerCase());
    if (old) {
      stmts.push(db().prepare("UPDATE tools SET news_date = ?, news_text = ?, news_source = ?, news_url = ?, amount_usd = COALESCE(?, amount_usd), amount_label = COALESCE(?, amount_label), round = COALESCE(?, round) WHERE id = ?")
        .bind(a.date, String(r.news_text || a.title).slice(0, 140), a.source, a.url, amount, amount ? String(r.amount_label || "").slice(0, 30) : null, amount ? String(r.round || "").slice(0, 30) : null, old.id));
      continue;
    }
    const s = (k: string, fb = "要確認", n = 60) => String(r[k] || fb).slice(0, n);
    const id = "t" + (await shortId(name.toLowerCase())).slice(0, 8);
    stmts.push(db().prepare(
      `INSERT OR IGNORE INTO tools (id, sort, name, org, hq, made_in_japan, use_case, status, platforms, lang, price, how, news_date, news_text, news_source, news_url, amount_usd, amount_label, round, added_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).bind(id, --top, name, s("org", "不明", 40), s("hq", "不明", 30), r.made_in_japan ? 1 : 0, USES[r.use_case] ? r.use_case : "desk",
      ["提供中", "予約受付中", "テスト中"].includes(r.status) ? r.status : "提供中", s("platforms"), s("lang"), s("price"), String(r.how).slice(0, 160),
      a.date, String(r.news_text || a.title).slice(0, 140), a.source, a.url, amount, amount ? s("amount_label", "", 30) : null, amount ? s("round", "", 30) : null));
    byName.set(name.toLowerCase(), { id, name, sort: top });
  }
  if (stmts.length) await db().batch(stmts);
  return true;
}

const PLAN_SYS = `あなたはAIサービスの料金表を管理する編集者です。現在の料金表と、最近のニュースを渡します。
ニュースの中に、表のサービスについて「一般向け有料プランの月額料金が新しく決まった・変わった」と明記されている場合だけ、更新内容を返してください。推測は禁止です。
次の形のJSON配列だけを返してください（該当なしなら []）:
[{"i":ニュース番号,"name":"表のサービス名をそのまま","plan":"プラン名","price":"例: $20/月 や ¥3,000/月"}]`;

const JP_SYS = `あなたは日本のAIニュースサイトの編集者です。各ニュースが「日本の企業が、一般の人向けに新しいAIサービス（アプリ・機能）を始めた、または始めると発表した」話かを判定してください。企業向け・実証実験だけのものは対象外です。
次の形のJSON配列だけを返してください（該当なしなら []）:
[{"i":番号,"name":"サービス名","org":"会社名","started":"例: 2026年12月開始 / 2027年春予定","descr":"何ができるかを1〜2文"}]`;

/** Weekly: price changes and new Japanese consumer services, both taken from the news. */
export async function weeklyCatalogTick() {
  const last = await getState("catalog_weekly");
  if (last && Date.now() - Date.parse(last.at.replace(" ", "T") + "Z") < 7 * 864e5) return false;

  const { results: plans } = await db().prepare("SELECT name, plan, price FROM plans ORDER BY sort").all<{ name: string; plan: string; price: string }>();
  const { results: pa } = await db().prepare(
    `SELECT url, title, summary FROM articles WHERE auto = 1 AND published_at >= ? AND (title || summary) GLOB '*[0-9]*'
       AND (title LIKE '%料金%' OR title LIKE '%価格%' OR title LIKE '%値上げ%' OR title LIKE '%値下げ%' OR title LIKE '%プラン%' OR title LIKE '%月額%' OR summary LIKE '%月額%')
     ORDER BY score DESC LIMIT 8`
  ).bind(ago(24 * 8)).all<{ url: string; title: string; summary: string }>();
  const { results: ja } = await db().prepare(
    "SELECT url, title, summary FROM articles WHERE auto = 1 AND domestic = 1 AND category = 'products' AND score >= 60 AND published_at >= ? ORDER BY score DESC LIMIT 10"
  ).bind(ago(24 * 8)).all<{ url: string; title: string; summary: string }>();
  if (ja.length < 3) return false; // too early after launch: try again next run

  if (pa.length) {
    const table = plans.map((p) => `${p.name} / ${p.plan} / ${p.price}`).join("\n");
    const out = await askJson(PLAN_SYS, `現在の料金表:\n${table}\n\nニュース:\n${pa.map((a, i) => `[${i}] ${a.title}：${a.summary}`).join("\n")}`, 600);
    const names = new Set(plans.map((p) => p.name));
    const ups = (Array.isArray(out) ? out : []).filter((u: any) => names.has(u?.name) && pa[Number(u.i)] && /\d|無料/.test(String(u.price || "")));
    if (ups.length) await db().batch(ups.map((u: any) => db().prepare("UPDATE plans SET plan = ?, price = ?, note_url = ?, updated_at = datetime('now') WHERE name = ?").bind(String(u.plan || "").slice(0, 40), String(u.price).slice(0, 40), pa[Number(u.i)].url, u.name)));
  }

  {
    const out = await askJson(JP_SYS, ja.map((a, i) => `[${i}] ${a.title}：${a.summary}`).join("\n"), 900);
    const adds = (Array.isArray(out) ? out : []).filter((s: any) => s?.name && s.org && s.descr && ja[Number(s.i)]);
    if (adds.length) await db().batch(adds.map((s: any) => db().prepare("INSERT OR IGNORE INTO jp_services (name, org, started, descr, url) VALUES (?, ?, ?, ?, ?)").bind(String(s.name).slice(0, 40), String(s.org).slice(0, 30), String(s.started || "提供中").slice(0, 30), String(s.descr).slice(0, 140), ja[Number(s.i)].url)));
  }
  await setState("catalog_weekly", "1");
  return true;
}
