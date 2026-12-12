import { env } from "cloudflare:workers";
import { FEEDS, AI_WORDS, LINK_ONLY, EXCLUDED, type Feed } from "./feeds";
import { parseFeed, parseHfPapers, cleanTitle, normUrl, toIso, jst, grams, jaccard, words, shortId, type RawItem } from "./parse";
import { askJson, aiAvailable, getState, setState } from "./ai";
import { CATS, TOPICS } from "../static";

const db = () => env.DB;
const UA = "Mozilla/5.0 (compatible; AIimaBot/1.0; +https://aiima.jp/about)";
const MAX_AGE_H = 36;
const FEEDS_PER_TICK = 4;
const ITEMS_PER_TICK = 10;

/** Read at most `max` bytes: feeds are newest-first, and the free plan gives each run only 10 ms of CPU. */
async function readCapped(url: string, max = 70_000) {
  const r = await fetch(url, { headers: { "user-agent": UA, accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, application/json;q=0.9, */*;q=0.5" }, signal: AbortSignal.timeout(9000), redirect: "follow" });
  if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`);
  const reader = r.body.getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  while (n < max) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    parts.push(value);
  }
  reader.cancel().catch(() => {});
  const buf = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { buf.set(p, o); o += p.byteLength; }
  // Some Japanese government feeds are Shift_JIS.
  const head = new TextDecoder("latin1").decode(buf.subarray(0, 200));
  const enc = (r.headers.get("content-type")?.match(/charset=([\w-]+)/i)?.[1] || head.match(/encoding=["']([\w-]+)["']/i)?.[1] || "utf-8").toLowerCase();
  return new TextDecoder(/shift_jis|sjis|x-sjis|windows-31j|cp932/.test(enc) ? "shift_jis" : /euc-jp/.test(enc) ? "euc-jp" : "utf-8").decode(buf);
}

const nightJST = () => { const h = new Date(Date.now() + 9 * 3600e3).getUTCHours(); return h >= 1 && h < 6; };

export async function fetchTick() {
  const { results } = await db().prepare("SELECT id, checked_at FROM feed_state").all<{ id: string; checked_at: string | null }>();
  const last = Object.fromEntries(results.map((r) => [r.id, r.checked_at ? Date.parse(r.checked_at.replace(" ", "T") + "Z") : 0]));
  const now = Date.now();
  const due = FEEDS.map((f) => ({ f, over: now - (last[f.id] || 0) - f.every * (nightJST() ? 2 : 1) * 6e4 }))
    .filter((x) => x.over >= -60_000)
    .sort((a, b) => b.over - a.over)
    .map((x) => x.f)
    // Search engines rate-limit shared Cloudflare addresses: at most one search of each kind per run.
    .filter((f, _, arr) => (!f.gnews || arr.find((x) => x.gnews) === f) && (!f.bing || arr.find((x) => x.bing) === f))
    .slice(0, FEEDS_PER_TICK);
  if (!due.length) return 0;

  const got = await Promise.all(due.map(async (f) => {
    try {
      const body = await readCapped(f.url, f.kind === "hf-papers" ? 400_000 : 70_000);
      return { f, items: f.kind === "hf-papers" ? parseHfPapers(body, f.take) : parseFeed(body, f.take ?? 25) };
    } catch (e) {
      return { f, items: [] as RawItem[], err: (e as Error).message || "error" };
    }
  }));

  const { results: blocked } = await db().prepare("SELECT pattern FROM excluded_sources").all<{ pattern: string }>();
  const isBlocked = (src: string, url: string) => blocked.some((b) => src.includes(b.pattern) || url.includes(b.pattern));
  const cutoff = now - MAX_AGE_H * 3600e3;
  const cands: { f: Feed; url: string; title: string; snippet: string; source: string; published: string }[] = [];
  for (const { f, items } of got) {
    for (const it of items) {
      const published = toIso(it.published);
      if (Date.parse(published) < cutoff) continue;
      let source = ((f.gnews || f.bing) && it.source) || f.name;
      let title = f.gnews ? cleanTitle(it.title, it.source) : it.title;
      // Yahoo!ニュース titles end with the original publisher: "…（ITmedia NEWS）"
      const pub = /Yahoo/.test(source) ? title.match(/\s*[（(]([^（）()]{2,30})[）)]\s*$/) : null;
      if (pub) { source = pub[1]; title = title.slice(0, pub.index).trim(); }
      if (f.filter && !AI_WORDS.test(title + " " + it.snippet)) continue;
      if (EXCLUDED.some((re) => re.test(source) || re.test(it.url)) || isBlocked(source, it.url)) continue;
      cands.push({ f, url: normUrl(it.url), title: title.slice(0, 300), snippet: it.snippet, source: source.slice(0, 60), published });
    }
  }

  let added = 0;
  const perFeed: Record<string, number> = {};
  if (cands.length) {
    const seenRes = await db().batch(cands.map((c) => db().prepare("INSERT OR IGNORE INTO seen (url) VALUES (?)").bind(c.url)));
    const fresh = cands.filter((_, i) => (seenRes[i].meta.changes ?? 0) > 0);
    if (fresh.length) {
      await db().batch(fresh.map((c) => db().prepare(
        "INSERT OR IGNORE INTO inbox (url, feed, source, title, snippet, lang, domestic, first_party, published_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(c.url, c.f.id, c.source, c.title, c.snippet, c.f.lang, c.f.domestic ? 1 : 0, c.f.fp ? 1 : 0, c.published)));
      for (const c of fresh) perFeed[c.f.id] = (perFeed[c.f.id] || 0) + 1;
      added = fresh.length;
    }
  }
  await db().batch(got.map(({ f, err }) => err
    ? db().prepare("INSERT INTO feed_state (id, err_at, err, checked_at) VALUES (?, datetime('now'), ?, datetime('now')) ON CONFLICT(id) DO UPDATE SET err_at = excluded.err_at, err = excluded.err, checked_at = excluded.checked_at").bind(f.id, err.slice(0, 200))
    : db().prepare("INSERT INTO feed_state (id, ok_at, last_new, checked_at, err) VALUES (?, datetime('now'), ?, datetime('now'), NULL) ON CONFLICT(id) DO UPDATE SET ok_at = excluded.ok_at, last_new = excluded.last_new, checked_at = excluded.checked_at, err = NULL").bind(f.id, perFeed[f.id] || 0)));
  return added;
}

// ---------------------------------------------------------------- AI editor

const SLUGS = TOPICS.flatMap((g) => g[1].map((t) => t[0]));
const SYSTEM = `あなたは日本のAIニュースサイト「AIいま」の編集者です。読者は30〜50代の一般の社会人で、専門家ではありません。
私たちは他社の記事を書き写したり翻訳したりせず、「何が起きたか」という事実だけを自分の言葉で短く伝え、詳しくは元の記事へ案内します。
渡された記事（見出しと冒頭の抜粋）それぞれについて、次の形のJSON配列だけを返してください。説明文やコードブロックは不要です。
[{"i":番号,"keep":true,"title":"","summary":"","why":"","category":"","tags":[],"importance":0,"domestic":false,"key":""}]
- keep: AI（人工知能・生成AI・AI企業・AI関連の規制や事件）が主題のニュースならtrue。広告、セール、求人、セミナー・ウェビナー・イベントの告知、AIがついでに出てくるだけの記事はfalse。falseならほかの項目は空でよい。
- title: 日本語の見出し。40字以内。元の見出しをそのまま使わず、事実を自分の言葉で。誇張や煽りはしない。
- summary: 日本語で1〜2文、100字以内。誰が・何を・いつ、という事実だけを自分の言葉で書く。抜粋の文章を訳したりなぞったりしない。引用（「」で元の文を写すこと）はしない。抜粋にない数字や詳細は足さない。「扱い: 見出しのみ」の記事は、見出しから分かる事実だけを1文・40字以内で。
- 個人の扱い: 事件・事故・逮捕・訴訟などで、政治家や企業の代表者など公人以外の個人名は書かない（「〇〇県の男性」などにする）。容疑や疑いの段階は「〜の疑い」「〜と報じられた」と書き、断定しない。
- why: 読者の仕事や暮らしにとっての意味を1文、50字以内。
- category: ${Object.keys(CATS).join(" / ")} のどれか（models=AIモデル, products=製品・サービス, industry=業界・企業・規制・事件, paper=研究, tip=使い方, opinion=論評）。
- tags: 次の中から最大3つ: ${SLUGS.join(", ")}。日本の企業・行政・事件・利用者に関わるなら必ず japan を入れる。
- importance: 0〜100。一般の日本人にとっての重要度。大手の新モデル・新機能、国内の大きな動き、被害や規制は高め。小さな更新や宣伝色が強いものは低め。
- domestic: 日本国内の企業・行政・事件・利用者に関わるならtrue。
- key: 同じ出来事を見分けるための英語キーワード3〜6語（小文字、会社名と出来事。例 "openai gpt-6 release"）。`;

type Inbox = { url: string; feed: string; source: string; title: string; snippet: string; lang: string; domestic: number; first_party: number; published_at: string; tries: number };
type Recent = { id: string; source: string; title: string; orig_title: string | null; story_key: string | null; g?: Set<string>; og?: Set<string>; w?: Set<string> };

function findDup(rs: Recent[], title: string, key?: string) {
  const g = grams(title);
  const w = key ? words(key) : null;
  for (const r of rs) {
    r.g ??= grams(r.title);
    r.og ??= grams(r.orig_title || "");
    if (jaccard(g, r.og) >= 0.5 || jaccard(g, r.g) >= 0.5) return r;
    if (w && w.size >= 3 && r.story_key) {
      r.w ??= words(r.story_key);
      if (jaccard(w, r.w) >= 0.6) return r;
    }
  }
  return null;
}

async function addMention(r: Recent, it: Inbox) {
  const ins = await db().prepare("INSERT OR IGNORE INTO mentions (article_id, source, url, title) VALUES (?, ?, ?, ?)").bind(r.id, it.source, it.url, it.title).run();
  if ((ins.meta.changes ?? 0) > 0 && it.source !== r.source) {
    await db().prepare("UPDATE articles SET also_count = (SELECT COUNT(DISTINCT source) FROM mentions WHERE article_id = ? AND source != articles.source) WHERE id = ?").bind(r.id, r.id).run();
  }
}

export async function processTick() {
  await db().batch([
    db().prepare(`DELETE FROM inbox WHERE published_at < ? OR tries >= 3`).bind(new Date(Date.now() - MAX_AGE_H * 3600e3).toISOString()),
    db().prepare("DELETE FROM seen WHERE at < datetime('now', '-10 days')"),
  ]);
  const { results: items } = await db().prepare("SELECT * FROM inbox ORDER BY published_at DESC LIMIT ?").bind(ITEMS_PER_TICK).all<Inbox>();
  if (!items.length) return 0;

  const since = new Date(Date.now() - 48 * 3600e3).toISOString();
  const { results: recent } = await db().prepare("SELECT id, source, title, orig_title, story_key FROM articles WHERE auto = 1 AND published_at >= ? ORDER BY published_at DESC LIMIT 400").bind(since).all<Recent>();

  // 1) Cheap duplicate check before spending any AI.
  const todo: Inbox[] = [];
  for (const it of items) {
    const d = findDup(recent, it.title);
    if (d) { await addMention(d, it); await db().prepare("DELETE FROM inbox WHERE url = ?").bind(it.url).run(); }
    else todo.push(it);
  }
  if (!todo.length) return 0;
  if (!(await aiAvailable())) return 0;

  // 2) One AI call for the whole batch.
  const user = todo.map((it, i) => LINK_ONLY.test(it.source)
    ? `[${i}] 出典: ${it.source}\n扱い: 見出しのみ\n見出し: ${it.title}`
    : `[${i}] 出典: ${it.source}（${it.lang === "ja" ? "日本語" : "英語"}${it.first_party ? "・公式発表" : ""}）\n見出し: ${it.title}\n抜粋: ${it.snippet.slice(0, 420) || "（なし）"}`).join("\n\n");
  const out = await askJson(SYSTEM, user, 3800);
  if (!Array.isArray(out)) {
    await db().batch(todo.map((it) => db().prepare("UPDATE inbox SET tries = tries + 1 WHERE url = ?").bind(it.url)));
    return 0;
  }

  let added = 0;
  const done = new Set<number>();
  for (const r of out) {
    const i = Number(r?.i);
    const it = todo[i];
    if (!it || done.has(i)) continue;
    done.add(i);
    await db().prepare("DELETE FROM inbox WHERE url = ?").bind(it.url).run();
    if (!r.keep || !r.title || !r.summary) continue;
    const key = String(r.key || "").toLowerCase().slice(0, 80);
    const dup = findDup(recent, String(r.title), key);
    if (dup) { await addMention(dup, it); continue; }

    const category = CATS[r.category] ? r.category : "industry";
    const tags = [...new Set((Array.isArray(r.tags) ? r.tags : []).filter((t: string) => SLUGS.includes(t)))].slice(0, 3) as string[];
    const domestic = !!(r.domestic || it.domestic && tags.includes("japan"));
    if (domestic && !tags.includes("japan")) tags.push("japan");
    const imp = Math.max(0, Math.min(100, Number(r.importance) || 50));
    const score = Math.round(Math.max(40, Math.min(99, 40 + imp * 0.5 + (it.first_party ? 5 : 0) + (domestic ? 8 : 0))));
    const { date, time } = jst(it.published_at);
    const id = await shortId(it.url);
    const brief = LINK_ONLY.test(it.source);
    const title = String(r.title).slice(0, 60), summary = String(r.summary).slice(0, brief ? 60 : 140), why = String(r.why || "").slice(0, 120);
    const res = await db().prepare(
      `INSERT OR IGNORE INTO articles (id, date, time, source, handle, category, score, first_party, also_count, url, tags, title, summary, why, orig_title, story_key, lang, domestic, published_at, auto)
       VALUES (?, ?, ?, ?, NULL, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    ).bind(id, date, time, it.source, category, score, it.first_party, it.url, JSON.stringify(tags), title, summary, why, it.title, key, it.lang, domestic ? 1 : 0, it.published_at).run();
    if ((res.meta.changes ?? 0) > 0) {
      added++;
      recent.unshift({ id, source: it.source, title, orig_title: it.title, story_key: key });
    }
  }
  // Items the model skipped get another try later.
  const skipped = todo.filter((_, i) => !done.has(i));
  if (skipped.length) await db().batch(skipped.map((it) => db().prepare("UPDATE inbox SET tries = tries + 1 WHERE url = ?").bind(it.url)));

  if (added) await clearSeedOnce();
  return added;
}

/** The launch snapshot is replaced once enough live articles exist. */
async function clearSeedOnce() {
  if (await getState("seed_cleared")) return;
  const r = await db().prepare("SELECT COUNT(*) n FROM articles WHERE auto = 1").first<{ n: number }>();
  if ((r?.n ?? 0) < 15) return;
  await db().batch([
    db().prepare("DELETE FROM articles WHERE auto = 0"),
    db().prepare("DELETE FROM hot_stories"),
  ]);
  await setState("seed_cleared", "1");
}
