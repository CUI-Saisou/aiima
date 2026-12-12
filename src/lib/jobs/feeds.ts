/**
 * News sources. `every` is the minimum minutes between fetches.
 * `filter`: general feed, keep only items that look AI-related.
 * `domestic`: Japanese outlet or query; these get a ranking bonus because readers care most about Japan.
 *
 * Legal note (see /about and docs): search-engine news feeds (Google News, Bing News) are for
 * personal, non-commercial use only, so they are not used. Government sites publish under the
 * 政府標準利用規約 (reuse allowed with attribution); press releases are meant to be passed on.
 */
export type Feed = {
  id: string; name: string; url: string; lang: "ja" | "en"; every: number;
  fp?: boolean; filter?: boolean; domestic?: boolean; gnews?: boolean; bing?: boolean; take?: number; kind?: "hf-papers";
};


export const FEEDS: Feed[] = [
  // --- Japan: government (AI policy, rules, warnings)
  { id: "digital-go", name: "デジタル庁", url: "https://www.digital.go.jp/rss/news.xml", lang: "ja", every: 120, filter: true, domestic: true, fp: true },
  { id: "soumu", name: "総務省", url: "https://www.soumu.go.jp/news.rdf", lang: "ja", every: 120, filter: true, domestic: true, fp: true },
  // --- Japan: press (good news and bad news alike)
  { id: "itmedia-aiplus", name: "ITmedia AI+", url: "https://rss.itmedia.co.jp/rss/2.0/aiplus.xml", lang: "ja", every: 30, domestic: true },
  { id: "yahoo-it", name: "Yahoo!ニュース", url: "https://news.yahoo.co.jp/rss/categories/it.xml", lang: "ja", every: 30, filter: true, domestic: true },
  { id: "yahoo-biz", name: "Yahoo!ニュース", url: "https://news.yahoo.co.jp/rss/categories/business.xml", lang: "ja", every: 60, filter: true, domestic: true },
  { id: "yahoo-domestic", name: "Yahoo!ニュース", url: "https://news.yahoo.co.jp/rss/categories/domestic.xml", lang: "ja", every: 60, filter: true, domestic: true },
  { id: "itmedia-news", name: "ITmedia NEWS", url: "https://rss.itmedia.co.jp/rss/2.0/news_bursts.xml", lang: "ja", every: 60, filter: true, domestic: true },
  { id: "impress", name: "Impress Watch", url: "https://www.watch.impress.co.jp/data/rss/1.0/ipw/feed.rdf", lang: "ja", every: 60, filter: true, domestic: true },
  { id: "gigazine", name: "GIGAZINE", url: "https://gigazine.net/news/rss_2.0/", lang: "ja", every: 60, filter: true, domestic: true },
  { id: "prtimes", name: "PR TIMES", url: "https://prtimes.jp/index.rdf", lang: "ja", every: 60, filter: true, domestic: true, fp: true },
  { id: "publickey", name: "Publickey", url: "https://www.publickey1.jp/atom.xml", lang: "ja", every: 180, filter: true, domestic: true },
  // --- AI companies (first-party)
  { id: "openai", name: "OpenAI", url: "https://openai.com/news/rss.xml", lang: "en", every: 30, fp: true, take: 10 },
  { id: "google-ai", name: "Google", url: "https://blog.google/technology/ai/rss/", lang: "en", every: 60, fp: true, take: 10 },
  { id: "deepmind", name: "Google DeepMind", url: "https://deepmind.google/blog/rss.xml", lang: "en", every: 120, fp: true, take: 8 },
  { id: "microsoft-ai", name: "Microsoft", url: "https://blogs.microsoft.com/feed/", lang: "en", every: 120, fp: true, filter: true, take: 10 },
  { id: "nvidia", name: "NVIDIA", url: "https://blogs.nvidia.com/feed/", lang: "en", every: 120, fp: true, filter: true, take: 8 },
  { id: "huggingface", name: "Hugging Face", url: "https://huggingface.co/blog/feed.xml", lang: "en", every: 120, fp: true, take: 8 },
  // --- Global press
  { id: "techcrunch", name: "TechCrunch", url: "https://techcrunch.com/category/artificial-intelligence/feed/", lang: "en", every: 30 },
  { id: "verge", name: "The Verge", url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml", lang: "en", every: 30 },
  { id: "venturebeat", name: "VentureBeat", url: "https://venturebeat.com/category/ai/feed/", lang: "en", every: 60 },
  { id: "arstechnica", name: "Ars Technica", url: "https://arstechnica.com/ai/feed/", lang: "en", every: 60 },
  { id: "mittr", name: "MIT Technology Review", url: "https://www.technologyreview.com/topic/artificial-intelligence/feed", lang: "en", every: 180 },
  { id: "hn", name: "Hacker News", url: "https://hnrss.org/frontpage?q=AI+OR+LLM+OR+GPT+OR+Claude+OR+Gemini+OR+OpenAI&points=200", lang: "en", every: 60, take: 10 },
  // --- Research
  { id: "hf-papers", name: "Hugging Face Papers", url: "https://huggingface.co/api/daily_papers?limit=20", lang: "en", every: 360, kind: "hf-papers", take: 4 },
];

export const AI_WORDS = /(?:^|[^A-Za-z])(?:AI|A\.I\.|LLM|GPT|ChatGPT|Gemini|Claude|Copilot|OpenAI|Anthropic|DeepSeek|NVIDIA|Llama|Grok|Perplexity|Sora|Midjourney)(?:$|[^A-Za-z])|人工知能|生成AI|機械学習|深層学習|ディープラーニング|大規模言語モデル|エヌビディア|チャットGPT|ディープフェイク|AIエージェント/i;

/**
 * Newspapers and wire services: link only. We never pass their text to the AI and show just a
 * one-line pointer, because summarizing their articles risks 翻案 (adaptation) claims.
 */
export const LINK_ONLY = /読売|朝日新聞|日経|日本経済新聞|毎日新聞|産経|共同通信|時事通信|NHK|東京新聞|中日新聞|北海道新聞|西日本新聞|神戸新聞|京都新聞|河北新報|信濃毎日|ロイター|Reuters|Bloomberg|ブルームバーグ|AFP|AP通信|Associated Press|New York Times|ニューヨーク・タイムズ|Wall Street Journal|ウォール・ストリート|Financial Times|CNN|BBC/i;

/** Publishers who asked not to be included (removal requests): matched against source name or URL. */
export const EXCLUDED: RegExp[] = [];
