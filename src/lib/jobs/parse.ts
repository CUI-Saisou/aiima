/** Pure helpers for feeds and text. No Cloudflare imports, so they can be tested in Node. */

export type RawItem = { url: string; title: string; snippet: string; published: string | null; source?: string };

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };
export function decode(s: string) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
}
export const stripTags = (s: string) => decode(decode(s).replace(/<[^>]*>/g, " ")).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

function tag(block: string, names: string[]) {
  for (const n of names) {
    const re = new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, "i");
    const m = block.match(re);
    if (m) return m[1];
  }
  return "";
}
function link(block: string) {
  // Atom: <link rel="alternate" href="..."/>, RSS: <link>...</link>, RDF: rdf:about
  const alt = block.match(/<link\b[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i) || block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*rel=["']alternate["']/i);
  if (alt) return decode(alt[1]);
  const plain = block.match(/<link>([\s\S]*?)<\/link>/i);
  if (plain) {
    const u = decode(plain[1]).trim();
    // Bing News wraps the real address: …/apiclick.aspx?…&url=https%3a%2f%2f…
    const real = /bing\.com\/news\/apiclick/i.test(u) ? u.match(/[?&]url=([^&]+)/i) : null;
    return real ? decodeURIComponent(real[1]) : u;
  }
  const any = block.match(/<link\b[^>]*href=["']([^"']+)["']/i);
  if (any) return decode(any[1]);
  const about = block.match(/rdf:about=["']([^"']+)["']/i);
  return about ? decode(about[1]) : "";
}

/** RSS 2.0, RSS 1.0 (RDF) and Atom. Tolerates a truncated document: incomplete items are ignored. */
export function parseFeed(xml: string, max = 30): RawItem[] {
  const out: RawItem[] = [];
  const re = /<(item|entry)\b[\s\S]*?<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) && out.length < max) {
    const b = m[0];
    const url = link(b);
    const title = stripTags(tag(b, ["title"]));
    if (!url || !title) continue;
    const snippet = stripTags(tag(b, ["description", "summary", "content:encoded", "content"])).slice(0, 500);
    const published = tag(b, ["pubDate", "dc:date", "published", "updated"]).trim() || null;
    const source = stripTags(tag(b, ["source", "news:source"])) || undefined;
    out.push({ url, title, snippet, published, source });
  }
  return out;
}

export function parseHfPapers(json: string, max = 4): RawItem[] {
  try {
    const arr = JSON.parse(json) as any[];
    return arr
      .filter((x) => x?.paper?.id && x.paper.title)
      .sort((a, b) => (b.paper.upvotes || 0) - (a.paper.upvotes || 0))
      .slice(0, max)
      .map((x) => ({ url: `https://huggingface.co/papers/${x.paper.id}`, title: String(x.paper.title).replace(/\s+/g, " ").trim(), snippet: String(x.paper.summary || "").replace(/\s+/g, " ").slice(0, 500), published: x.publishedAt || x.paper.publishedAt || null }));
  } catch {
    return [];
  }
}

/** Google News titles end with " - Publisher". */
export function cleanTitle(title: string, source?: string) {
  let t = title.trim();
  if (source && t.endsWith(" - " + source)) t = t.slice(0, -(source.length + 3));
  return t.trim();
}

export function toIso(s: string | null, fallback = Date.now()) {
  const t = s ? Date.parse(s) : NaN;
  return new Date(Number.isFinite(t) ? Math.min(t, Date.now()) : fallback).toISOString();
}
export function jst(iso: string) {
  const d = new Date(Date.parse(iso) + 9 * 3600e3).toISOString();
  return { date: d.slice(0, 10), time: d.slice(11, 16) };
}

/** Strip tracking params and fragments so the same page is recognised. */
export function normUrl(u: string) {
  try {
    const x = new URL(u.trim());
    x.hash = "";
    for (const k of [...x.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref$|ref_src|source$|ncid|mc_)/i.test(k)) x.searchParams.delete(k);
    return x.toString();
  } catch {
    return u.trim();
  }
}

/** Character bigrams of a title; works for Japanese and English alike. */
export function grams(s: string) {
  const t = s.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");
  const g = new Set<string>();
  for (let i = 0; i < t.length - 1; i++) g.add(t.slice(i, i + 2));
  return g;
}
export function jaccard(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return 0;
  let n = 0;
  const [s, l] = a.size < b.size ? [a, b] : [b, a];
  for (const x of s) if (l.has(x)) n++;
  return n / (a.size + b.size - n);
}
export const words = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9.\-]+/).filter((w) => w.length > 1));

/** Pull the first JSON array/object out of a model reply. */
export function extractJson(text: unknown): any {
  if (text && typeof text === "object") return text;
  const s = String(text ?? "");
  const a = s.indexOf("["), o = s.indexOf("{");
  const start = a >= 0 && (o < 0 || a < o) ? a : o;
  if (start < 0) return null;
  const end = s.lastIndexOf(start === a ? "]" : "}");
  try {
    return JSON.parse(s.slice(start, end + 1));
  } catch {
    return null;
  }
}

export async function shortId(s: string) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s)));
  return [...h.slice(0, 5)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
