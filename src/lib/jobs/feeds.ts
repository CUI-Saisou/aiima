/**
 * News sources. `every` is the minimum minutes between fetches.
 * `filter`: general feed, keep only items that look AI-related.
 * `domestic`: Japanese outlet or query; these get a ranking bonus because readers care most about Japan.
 * `gnews`: Google News search feed; the real publisher comes from <source>.
 */
export type Feed = {
  id: string; name: string; url: string; lang: "ja" | "en"; every: number;
  fp?: boolean; filter?: boolean; domestic?: boolean; gnews?: boolean; bing?: boolean; take?: number; kind?: "hf-papers";
};

const gj = (q: string) => `https://news.google.com/rss/search?q=${encodeURIComponent(q + " when:1d")}&hl=ja&gl=JP&ceid=JP:ja`;
const bj = (q: string) => `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&setmkt=ja-JP&setlang=ja&qft=${encodeURIComponent('sortbydate="1"')}`;
const ge = (q: string) => `https://news.google.com/rss/search?q=${encodeURIComponent(q + " when:1d")}&hl=en-US&gl=US&ceid=US:en`;

export const FEEDS: Feed[] = [
  // --- Japan (good news and bad news alike)
  { id: "bing-ja-genai", name: "Bingニュース", url: bj("生成AI"), lang: "ja", every: 30, bing: true, domestic: true },
  { id: "bing-ja-apps", name: "Bingニュース", url: bj("ChatGPT OR Gemini OR Claude OR Copilot"), lang: "ja", every: 40, bing: true, domestic: true },
  { id: "bing-ja-trouble", name: "Bingニュース", url: bj("AI 詐欺 OR 被害 OR 逮捕 OR 炎上 OR 流出 OR ディープフェイク OR 規制"), lang: "ja", every: 40, bing: true, domestic: true },
  { id: "bing-ja-gov", name: "Bingニュース", url: bj("AI 政府 OR 自治体 OR 省 OR 法案"), lang: "ja", every: 60, bing: true, domestic: true },
  { id: "bing-ja-biz", name: "Bingニュース", url: bj("AI 提供開始 OR 発表 OR 導入 OR 資金調達"), lang: "ja", every: 60, bing: true, domestic: true },
  { id: "gn-ja-genai", name: "Googleニュース", url: gj("生成AI OR ChatGPT OR Gemini OR Claude"), lang: "ja", every: 120, gnews: true, domestic: true, take: 25 },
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
  { id: "gn-en-anthropic", name: "Google News", url: ge("Anthropic OR \"Claude AI\""), lang: "en", every: 60, gnews: true, take: 10 },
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
