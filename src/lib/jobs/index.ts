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
 * Runs every 10 minutes. The free plan allows ~10 ms of CPU per run; waiting on the network
 * does not count. Only parsing feeds is CPU-heavy, so it goes last: if a run is ever cut short,
 * everything else has already been saved.
 */
export async function runScheduled() {
  await ensureMigrated();
  const status = step("status", statusTick);

  const added = await step("process", processTick);
  await step("issues", issuesTick);
  if (added || (await due("hot", 30))) { await step("hot", recomputeHot); await mark("hot"); }
  if (await due("models", 20 * 60) && await due("models-try", 60)) { await mark("models-try"); if (await step("models", modelsTick)) await mark("models"); }
  if (await due("tools", 6 * 60)) { await step("tools", toolsTick); await mark("tools"); }
  await step("weekly-catalog", weeklyCatalogTick);
  await status;
  await step("fetch", fetchTick);
}
