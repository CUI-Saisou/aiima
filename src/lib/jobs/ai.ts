import { env } from "cloudflare:workers";
import { extractJson } from "./parse";

/**
 * Workers AI, kept inside the free daily allowance (10,000 neurons, resets 00:00 UTC).
 * We count usage ourselves and stop at BUDGET, so the site never runs up a bill.
 */
const MODELS = [
  { id: "@cf/google/gemma-4-26b-a4b-it", inN: 9091, outN: 27273 },
  { id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", inN: 26668, outN: 204805 },
];
const BUDGET = 8500;

const db = () => env.DB;
const utcDay = () => new Date().toISOString().slice(0, 10);

export async function getState(key: string) {
  const r = await db().prepare("SELECT value, at FROM job_state WHERE key = ?").bind(key).first<{ value: string; at: string }>();
  return r ?? null;
}
export async function setState(key: string, value: string) {
  await db().prepare("INSERT INTO job_state (key, value, at) VALUES (?, ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, at = excluded.at").bind(key, value).run();
}

export async function neuronsUsed() {
  const s = await getState("neurons:" + utcDay());
  return s ? Number(s.value) : 0;
}
async function addNeurons(n: number) {
  await db().prepare("INSERT INTO job_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS REAL) + ? AS TEXT), at = datetime('now')").bind("neurons:" + utcDay(), String(n), n).run();
}

export async function aiAvailable(reserve = 300) {
  return !!(env as any).AI && (await neuronsUsed()) + reserve < BUDGET;
}

/** Ask the model for JSON. Returns null when the budget is spent or the reply can't be parsed. */
export async function askJson(system: string, user: string, maxTokens = 2000): Promise<any> {
  const ai = (env as any).AI;
  if (!ai || !(await aiAvailable())) return null;
  for (const m of MODELS) {
    try {
      const gemma = m.id.includes("gemma");
      const r: any = await ai.run(m.id, {
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
        ...(gemma ? { max_completion_tokens: maxTokens + 1500, chat_template_kwargs: { enable_thinking: false } } : { max_tokens: maxTokens }),
        temperature: 0.2,
      });
      const u = r?.usage;
      const inT = u?.prompt_tokens ?? Math.ceil((system.length + user.length) / 2);
      const outT = u?.completion_tokens ?? Math.ceil(String(r?.response ?? "").length / 2);
      await addNeurons((inT * m.inN + outT * m.outN) / 1e6);
      const msg = r?.choices?.[0]?.message;
      const text = r?.response ?? msg?.content ?? "";
      const j = extractJson(text);
      if (j) return j;
      console.error("[ai] unparsable reply", m.id, JSON.stringify({ keys: Object.keys(r || {}), finish: r?.choices?.[0]?.finish_reason, usage: u, content: String(text).slice(0, 300), reasoning: String(msg?.reasoning_content ?? msg?.reasoning ?? "").slice(0, 200) }));
    } catch (e) {
      console.error("[ai]", m.id, (e as Error).message);
    }
  }
  return null;
}
