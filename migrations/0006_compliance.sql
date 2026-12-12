-- Compliance clean-up (2026-12-12): stop search-engine feeds, shorten third-party summaries,
-- newspapers and wire services become link-only, and add a publisher exclusion list.

DELETE FROM inbox WHERE feed LIKE 'bing-%' OR feed LIKE 'gn-%';
DELETE FROM feed_state WHERE id LIKE 'bing-%' OR id LIKE 'gn-%';

-- Third-party press: keep only the first sentence of the AI summary.
UPDATE articles SET summary = substr(summary, 1, instr(summary, '。'))
  WHERE auto = 1 AND first_party = 0 AND instr(summary, '。') > 0 AND instr(summary, '。') < length(summary);

-- Newspapers / wire services: link only, no summary text of their reporting.
UPDATE articles SET summary = '詳しくは元の記事をご覧ください。', why = ''
  WHERE auto = 1 AND (source LIKE '%読売%' OR source LIKE '%朝日新聞%' OR source LIKE '%日経%' OR source LIKE '%日本経済新聞%'
    OR source LIKE '%毎日新聞%' OR source LIKE '%産経%' OR source LIKE '%共同通信%' OR source LIKE '%時事通信%' OR source LIKE '%NHK%'
    OR source LIKE '%東京新聞%' OR source LIKE '%中日新聞%' OR source LIKE '%北海道新聞%' OR source LIKE '%西日本新聞%' OR source LIKE '%神戸新聞%'
    OR source LIKE '%京都新聞%' OR source LIKE '%河北新報%' OR source LIKE '%ロイター%' OR source LIKE '%Reuters%' OR source LIKE '%Bloomberg%'
    OR source LIKE '%ブルームバーグ%' OR source LIKE '%AFP%' OR source LIKE '%CNN%' OR source LIKE '%BBC%' OR source LIKE '%New York Times%'
    OR source LIKE '%Wall Street Journal%' OR source LIKE '%Financial Times%');

UPDATE hot_stories SET summary = (SELECT summary FROM articles WHERE articles.id = hot_stories.id)
  WHERE id IN (SELECT id FROM articles);

-- Publishers excluded on request (substring of source name or URL).
CREATE TABLE excluded_sources (
  pattern TEXT PRIMARY KEY,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

ALTER TABLE feedback ADD COLUMN done INTEGER NOT NULL DEFAULT 0
