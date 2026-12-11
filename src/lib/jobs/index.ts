import { ensureMigrated } from "../migrate";
import { getState, setState } from "./ai";
import { fetchTick, processTick } from "./news";
import { recomputeHot } from "./hot";
import { issuesTick } from "./issues";
import { modelsTick } from "./models";
import { statusTick } from "./status";
import { toolsTick, weeklyCatalogTick } from "./catalog";

async function due(key: string, minutes: number) {
  const s = await getState("run:" + key);
  return !s || Date.now() - Date.parse(s.at.replace(" ", "T") + "Z") >= minutes * 6e4;
}
const mark = (key: string) => setState("run:" + key, "1");
const step = async (name: string, fn: () => Promise<unknown>) => {
  try {
    const r = await fn();
    if (r) console.log(`[cron] ${name}:`, r);
    return r;
  } catch (e) {
    console.error(`[cron] ${name} failed:`, (e as Error).stack || e);
    return null;
  }
};

/**
 * Runs every 10 minutes. The free plan allows ~10 ms of CPU per run, so each run does one
 * "heavy" step (a daily job, or fetching a few feeds) plus summarizing a small batch.
 * Waiting on the network does not count toward CPU time.
 */
export async function runScheduled() {
  await ensureMigrated();
  const status = step("status", statusTick);

  if (await due("models", 20 * 60) && await due("models-try", 60)) { await mark("models-try"); if (await step("models", modelsTick)) await mark("models"); }
  else if (await due("tools", 6 * 60)) { await step("tools", toolsTick); await mark("tools"); }
  else if (!(await step("weekly-catalog", weeklyCatalogTick))) await step("fetch", fetchTick);

  const added = await step("process", processTick);
  await step("issues", issuesTick);
  if (added || (await due("hot", 30))) { await step("hot", recomputeHot); await mark("hot"); }
  await status;
}
