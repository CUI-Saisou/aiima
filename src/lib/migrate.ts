import { env } from "cloudflare:workers";

/**
 * Applies pending SQL files from /migrations on the first request of each isolate.
 * Uses the same `d1_migrations` table as `wrangler d1 migrations apply`, so both ways stay compatible.
 * This lets every git push upgrade the database without anyone running a command.
 */
const files = import.meta.glob("../../migrations/*.sql", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const MIGRATIONS = Object.entries(files)
  .map(([path, sql]) => ({ name: path.split("/").pop()!, sql }))
  .sort((a, b) => a.name.localeCompare(b.name));

const split = (sql: string) =>
  sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.replace(/^\s*--.*$/gm, "").trim())
    .filter(Boolean);

let pending: Promise<void> | null = null;

async function run() {
  const db = env.DB;
  await db.prepare("CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
  const { results } = await db.prepare("SELECT name FROM d1_migrations").all<{ name: string }>();
  const done = new Set(results.map((r) => r.name));
  for (const m of MIGRATIONS) {
    if (done.has(m.name)) continue;
    const stmts = split(m.sql).map((s) => db.prepare(s));
    stmts.push(db.prepare("INSERT INTO d1_migrations (name) VALUES (?)").bind(m.name));
    try {
      await db.batch(stmts); // one transaction: all or nothing
      console.log(`[migrate] applied ${m.name}`);
    } catch (e) {
      // Another isolate may have applied it at the same moment.
      const again = await db.prepare("SELECT 1 FROM d1_migrations WHERE name = ?").bind(m.name).first();
      if (!again) throw e;
    }
  }
}

export function ensureMigrated() {
  pending ??= run().catch((e) => {
    pending = null; // retry on the next request
    throw e;
  });
  return pending;
}
