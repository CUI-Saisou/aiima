import { env } from "cloudflare:workers";

const cache = new Map<string, string>();

function random(bytes = 32) {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...b)).replace(/=+$/, "");
}

/**
 * Returns a secret from Worker secrets if set, otherwise a random value generated once and kept in D1.
 * INSERT OR IGNORE makes concurrent first requests agree on a single value.
 */
export async function serverSecret(name: "BETTER_AUTH_SECRET" | "IP_SALT"): Promise<string> {
  const fromEnv = (env as unknown as Record<string, string | undefined>)[name];
  if (fromEnv) return fromEnv;
  const hit = cache.get(name);
  if (hit) return hit;
  const db = env.DB;
  await db.prepare("INSERT OR IGNORE INTO app_config (key, value) VALUES (?, ?)").bind(name, random()).run();
  const row = await db.prepare("SELECT value FROM app_config WHERE key = ?").bind(name).first<{ value: string }>();
  if (!row) throw new Error(`missing ${name}`);
  cache.set(name, row.value);
  return row.value;
}
