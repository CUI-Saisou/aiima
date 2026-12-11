import { env } from "cloudflare:workers";
import { askJson } from "./ai";

const db = () => env.DB;
const DAY = 864e5;
const jstNow = () => new Date(Date.now() + 9 * 3600e3);
const ymd = (d: Date) => d.toISOString().slice(0, 10);

const SYSTEM = `あなたは日本のAIニュースサイト「AIいま」の編集長です。読者は30〜50代の一般の社会人です。
渡されたニュース一覧をもとに、その期間のAIの動きをまとめた導入文を書いてください。
- 日本語で3文、120〜180字。です・ます調。
- 一覧に書かれている事実だけを使い、推測や誇張はしない。
- 国内の動きがあれば必ず触れる。
次の形のJSONだけを返してください: {"intro":"..."}`;

async function write(kind: string, key: string, from: string, to: string, label: string) {
  const exists = await db().prepare("SELECT 1 FROM issues WHERE kind = ? AND key = ?").bind(kind, key).first();
  if (exists) return false;
  const { results } = await db().prepare(
    "SELECT title, summary, domestic FROM articles WHERE auto = 1 AND date >= ? AND date <= ? ORDER BY score DESC, also_count DESC LIMIT 10"
  ).bind(from, to).all<{ title: string; summary: string; domestic: number }>();
  if (results.length < 3) return false;
  const list = results.map((a, i) => `${i + 1}. ${a.domestic ? "［国内］" : ""}${a.title}：${a.summary}`).join("\n");
  const out = await askJson(SYSTEM, `期間: ${label}\n\n${list}`, 500);
  const intro = typeof out?.intro === "string" ? out.intro.trim().slice(0, 300) : "";
  if (!intro) return false;
  await db().prepare("INSERT OR REPLACE INTO issues (kind, key, intro) VALUES (?, ?, ?)").bind(kind, key, intro).run();
  return true;
}

/** Runs from 7:30 JST: yesterday's daily, last week's weekly (Mon–Sun), last month's monthly. */
export async function issuesTick() {
  const n = jstNow();
  if (n.getUTCHours() * 60 + n.getUTCMinutes() < 7 * 60 + 30) return false;
  const today = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
  const y = ymd(new Date(today.getTime() - DAY));
  if (await write("daily", y, y, y, `${y}（1日分）`)) return true;

  const dow = (today.getUTCDay() + 6) % 7; // Monday = 0
  const thisMon = new Date(today.getTime() - dow * DAY);
  const lastMon = ymd(new Date(thisMon.getTime() - 7 * DAY)), lastSun = ymd(new Date(thisMon.getTime() - DAY));
  if (await write("weekly", lastMon, lastMon, lastSun, `${lastMon}〜${lastSun}（1週間）`)) return true;

  const firstThis = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), 1));
  const lastMonthEnd = new Date(firstThis.getTime() - DAY);
  const m = ymd(lastMonthEnd).slice(0, 7);
  return write("monthly", m, m + "-01", ymd(lastMonthEnd), `${m}（1か月）`);
}
