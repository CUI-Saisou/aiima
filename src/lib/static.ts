export const CATS: Record<string, string> = {
  models: "モデル", products: "プロダクト", industry: "業界", paper: "論文", tip: "使い方", opinion: "オピニオン",
};

export const USES: Record<string, string> = {
  meeting: "会議・議事録", voice: "音声入力", research: "調べもの・資料", desk: "パソコン作業の相棒", life: "暮らし・買い物", privacy: "プライバシー重視",
};

export const TOPICS: [string, [string, string][]][] = [
  ["会社とサービス", [["openai", "OpenAI / ChatGPT"], ["anthropic", "Anthropic / Claude"], ["google", "Google / Gemini"], ["lineyahoo", "LINEヤフー"], ["microsoft", "Microsoft / Copilot"], ["nvidia", "NVIDIA"], ["deepseek", "DeepSeek"], ["minimax", "MiniMax"], ["huggingface", "Hugging Face"], ["startup", "AIスタートアップ"], ["japan", "国内企業・日本の動き"]]],
  ["技術", [["agent", "AIエージェント"], ["coding", "AIコーディング"], ["multimodal", "マルチモーダル"], ["image-gen", "画像生成"], ["opensource", "オープンソース"], ["mcp", "MCPとツール連携"], ["safety", "安全性・セキュリティ"]]],
  ["暮らしと仕事", [["life", "暮らし・買い物"], ["learning", "学び・リスキリング"], ["finance", "お金・金融"], ["policy", "ルール・規制"]]],
  ["記事の種類", [["model-releases", "モデル発表"], ["product-updates", "製品アップデート"], ["benchmarks", "評価・ベンチマーク"], ["tutorials", "使い方・チュートリアル"], ["opinions", "有識者の見方"]]],
];
export const TOPIC_NAME: Record<string, string> = Object.fromEntries(TOPICS.flatMap((g) => g[1]));

export const SCENES: [string, string[]][] = [
  ["会議のメモを取る時間がない", ["granola", "plaudone", "ambi"]],
  ["キーボードを打つのが面倒", ["wispr"]],
  ["海外の情報も日本語で調べたい", ["felo"]],
  ["ネットで一番お得に買いたい", ["dondo"]],
  ["散らばった仕事の情報を思い出したい", ["littlebird", "skye"]],
  ["人に見られたくない相談をしたい", ["maple"]],
];

/** Official status pages. Reports on this site are counted from users and are not official. */
export const SERVICES: { id: string; name: string; org: string; status?: string }[] = [
  { id: "chatgpt", name: "ChatGPT", org: "OpenAI", status: "https://status.openai.com/" },
  { id: "claude", name: "Claude", org: "Anthropic", status: "https://status.anthropic.com/" },
  { id: "gemini", name: "Gemini", org: "Google", status: "https://www.google.com/appsstatus/dashboard/" },
  { id: "copilot", name: "Microsoft Copilot", org: "Microsoft", status: "https://status.cloud.microsoft/" },
  { id: "perplexity", name: "Perplexity", org: "Perplexity", status: "https://status.perplexity.com/" },
  { id: "line", name: "LINE（Agent i など）", org: "LINEヤフー" },
];

// Prices are reference values; verify against official pages before each update.
export const PLANS = [
  { name: "ChatGPT", org: "OpenAI", free: "あり", plan: "Plus", price: "$20/月（目安）", good: "画像・音声・エージェント" },
  { name: "Claude", org: "Anthropic", free: "あり", plan: "Pro", price: "$20/月（目安）", good: "長文・資料作成・コード" },
  { name: "Gemini", org: "Google", free: "あり", plan: "Google AI Pro", price: "¥2,900/月（目安）", good: "Gmail・ドキュメント連携" },
  { name: "Microsoft Copilot", org: "Microsoft", free: "あり", plan: "Microsoft 365 に付帯", price: "プランによる", good: "Word・Excelと一体" },
  { name: "Perplexity", org: "Perplexity", free: "あり", plan: "Pro", price: "$20/月（目安）", good: "出典付きの検索回答" },
  { name: "LINE（AIトークサジェスト等）", org: "LINEヤフー", free: "あり", plan: "LYPプレミアム ライト", price: "¥290/月", good: "LINE特化のサブスク" },
  { name: "だれでもAI", org: "ソフトバンク", free: "無料", plan: "—", price: "無料", good: "話題のAIを気軽に体験" },
];

export const JP_SERVICES = [
  { name: "Agent i", org: "LINEヤフー", when: "2026年4月開始", desc: "日常に寄り添うAIエージェント。LINEやYahoo! JAPANのサービスを横断して相談に応える。" },
  { name: "Agent i in chat", org: "LINEヤフー", when: "2026年内予定", desc: "LINEのトークでAgent iを呼び出し、会話の文脈を踏まえて回答。要約やレシートからの割り勘計算も順次。" },
  { name: "AIトークサジェスト", org: "LINEヤフー", when: "提供中", desc: "返信や話題の提案、口調の変換、誤字の修正。" },
  { name: "おでかけAIアシスタント", org: "ヤフー", when: "2025年9月開始", desc: "旅行やおでかけの計画をAIに相談できる。" },
  { name: "だれでもAI", org: "ソフトバンク", when: "2026年4月17日開始", desc: "話題のAIを簡単な操作で体験できる無料サービス。ブラウザーからすぐ使える。" },
  { name: "うまみー！", org: "ぐるなび", when: "2026年1月開始", desc: "食のAIエージェントアプリ。お店選びを会話で手伝う。" },
];
