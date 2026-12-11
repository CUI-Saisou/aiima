/** Tiny in-isolate cache for public, non-personal reads. Cuts D1 reads when traffic spikes. */
const store = new Map<string, { at: number; v: unknown }>();
const TTL = 60_000;
const MAX = 300;

export async function memo<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.v as T;
  const v = await fn();
  if (store.size >= MAX) store.delete(store.keys().next().value!);
  store.set(key, { at: Date.now(), v });
  return v;
}
