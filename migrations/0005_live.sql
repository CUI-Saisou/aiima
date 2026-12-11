-- Live updates: ingestion queue, story clustering, official status, model leaderboard, editable plans.

ALTER TABLE articles ADD COLUMN orig_title TEXT;
ALTER TABLE articles ADD COLUMN story_key TEXT;
ALTER TABLE articles ADD COLUMN lang TEXT NOT NULL DEFAULT 'ja';
ALTER TABLE articles ADD COLUMN domestic INTEGER NOT NULL DEFAULT 0;
ALTER TABLE articles ADD COLUMN published_at TEXT;
ALTER TABLE articles ADD COLUMN auto INTEGER NOT NULL DEFAULT 0;
ALTER TABLE articles ADD COLUMN tool_checked INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX articles_url_idx ON articles (url) WHERE url IS NOT NULL;
CREATE INDEX articles_pub_idx ON articles (published_at DESC);

-- Every URL we have looked at, so nothing is summarized twice.
CREATE TABLE seen (
  url TEXT PRIMARY KEY,
  at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Items waiting for the AI editor.
CREATE TABLE inbox (
  url TEXT PRIMARY KEY,
  feed TEXT NOT NULL,
  source TEXT NOT NULL,
  title TEXT NOT NULL,
  snippet TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL,
  domestic INTEGER NOT NULL DEFAULT 0,
  first_party INTEGER NOT NULL DEFAULT 0,
  published_at TEXT NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX inbox_pub_idx ON inbox (published_at DESC);

-- Other outlets covering the same story as an article.
CREATE TABLE mentions (
  article_id TEXT NOT NULL,
  source TEXT NOT NULL,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (article_id, url)
);

CREATE TABLE feed_state (
  id TEXT PRIMARY KEY,
  ok_at TEXT,
  err_at TEXT,
  err TEXT,
  last_new INTEGER NOT NULL DEFAULT 0,
  checked_at TEXT
);

CREATE TABLE job_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Editor's note for daily / weekly / monthly issues.
CREATE TABLE issues (
  kind TEXT NOT NULL,
  key TEXT NOT NULL,
  intro TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (kind, key)
);

CREATE TABLE status_official (
  service TEXT PRIMARY KEY,
  indicator TEXT NOT NULL,
  description TEXT NOT NULL,
  checked_at TEXT NOT NULL
);

-- Leaderboard from LMArena (CC BY 4.0).
DROP TABLE models;
CREATE TABLE models (
  category TEXT NOT NULL,
  rank INTEGER NOT NULL,
  name TEXT NOT NULL,
  org TEXT NOT NULL,
  license TEXT NOT NULL,
  rating REAL NOT NULL,
  votes INTEGER NOT NULL,
  published TEXT NOT NULL,
  PRIMARY KEY (category, name)
);

ALTER TABLE tools ADD COLUMN added_at TEXT;

CREATE TABLE plans (
  name TEXT PRIMARY KEY,
  sort INTEGER NOT NULL,
  org TEXT NOT NULL,
  free TEXT NOT NULL,
  plan TEXT NOT NULL,
  price TEXT NOT NULL,
  good TEXT NOT NULL,
  note_url TEXT,
  updated_at TEXT
);
INSERT INTO plans (name, sort, org, free, plan, price, good) VALUES
  ('ChatGPT', 1, 'OpenAI', 'あり', 'Plus', '$20/月（目安）', '画像・音声・エージェント'),
  ('Claude', 2, 'Anthropic', 'あり', 'Pro', '$20/月（目安）', '長文・資料作成・コード'),
  ('Gemini', 3, 'Google', 'あり', 'Google AI Pro', '¥2,900/月（目安）', 'Gmail・ドキュメント連携'),
  ('Microsoft Copilot', 4, 'Microsoft', 'あり', 'Microsoft 365 に付帯', 'プランによる', 'Word・Excelと一体'),
  ('Perplexity', 5, 'Perplexity', 'あり', 'Pro', '$20/月（目安）', '出典付きの検索回答'),
  ('LINE（AIトークサジェスト等）', 6, 'LINEヤフー', 'あり', 'LYPプレミアム ライト', '¥290/月', 'LINE特化のサブスク'),
  ('だれでもAI', 7, 'ソフトバンク', '無料', '—', '無料', '話題のAIを気軽に体験');

CREATE TABLE jp_services (
  name TEXT PRIMARY KEY,
  org TEXT NOT NULL,
  started TEXT NOT NULL,
  descr TEXT NOT NULL,
  url TEXT,
  added_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO jp_services (name, org, started, descr, added_at) VALUES
  ('Agent i', 'LINEヤフー', '2026年4月開始', '日常に寄り添うAIエージェント。LINEやYahoo! JAPANのサービスを横断して相談に応える。', '2026-12-08 00:00:06'),
  ('Agent i in chat', 'LINEヤフー', '2026年内予定', 'LINEのトークでAgent iを呼び出し、会話の文脈を踏まえて回答。要約やレシートからの割り勘計算も順次。', '2026-12-08 00:00:05'),
  ('AIトークサジェスト', 'LINEヤフー', '提供中', '返信や話題の提案、口調の変換、誤字の修正。', '2026-12-08 00:00:04'),
  ('おでかけAIアシスタント', 'ヤフー', '2025年9月開始', '旅行やおでかけの計画をAIに相談できる。', '2026-12-08 00:00:03'),
  ('だれでもAI', 'ソフトバンク', '2026年4月17日開始', '話題のAIを簡単な操作で体験できる無料サービス。ブラウザーからすぐ使える。', '2026-12-08 00:00:02'),
  ('うまみー！', 'ぐるなび', '2026年1月開始', '食のAIエージェントアプリ。お店選びを会話で手伝う。', '2026-12-08 00:00:01')
