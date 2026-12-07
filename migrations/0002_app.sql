-- Content
CREATE TABLE articles (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,            -- JST YYYY-MM-DD
  time TEXT NOT NULL DEFAULT '', -- JST HH:MM
  source TEXT NOT NULL,
  handle TEXT,
  category TEXT NOT NULL,        -- models|products|industry|paper|tip|opinion
  score INTEGER NOT NULL,
  first_party INTEGER NOT NULL DEFAULT 0,
  also_count INTEGER NOT NULL DEFAULT 0,
  url TEXT,
  tags TEXT NOT NULL DEFAULT '[]', -- JSON array of topic slugs
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  why TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX articles_date_idx ON articles (date DESC, time DESC);
CREATE INDEX articles_score_idx ON articles (score DESC);

CREATE TABLE hot_stories (
  id TEXT PRIMARY KEY,
  rank INTEGER NOT NULL,
  heat INTEGER NOT NULL,
  trend INTEGER NOT NULL,
  badge TEXT,
  sources INTEGER NOT NULL,
  participants INTEGER NOT NULL,
  related TEXT NOT NULL DEFAULT '[]',
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE models (
  id INTEGER PRIMARY KEY,
  rank INTEGER NOT NULL,
  name TEXT NOT NULL,
  org TEXT NOT NULL,
  released TEXT NOT NULL,
  coverage INTEGER NOT NULL,
  score REAL NOT NULL,
  open_weights INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE tools (
  id TEXT PRIMARY KEY,
  sort INTEGER NOT NULL,
  name TEXT NOT NULL,
  org TEXT NOT NULL,
  hq TEXT NOT NULL,
  made_in_japan INTEGER NOT NULL DEFAULT 0,
  use_case TEXT NOT NULL,
  status TEXT NOT NULL,
  platforms TEXT NOT NULL,
  lang TEXT NOT NULL,
  price TEXT NOT NULL,
  how TEXT NOT NULL,
  news_date TEXT NOT NULL,
  news_text TEXT NOT NULL,
  news_source TEXT NOT NULL,
  news_url TEXT NOT NULL,
  amount_usd REAL,
  amount_label TEXT,
  round TEXT
);

-- Member data (deleted with the user)
CREATE TABLE stars (
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  article_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, article_id)
);
CREATE TABLE reads (
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  article_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, article_id)
);
CREATE TABLE follows (
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, topic)
);

-- Feedback and outage reports (IP is stored only as a salted hash)
CREATE TABLE feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  body TEXT NOT NULL,
  email TEXT,
  ip_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE status_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  service TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX status_reports_idx ON status_reports (service, created_at);
