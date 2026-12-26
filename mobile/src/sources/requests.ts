// Bound both memory use and how long a slow host can occupy a connection.
export async function fetchSource(url: string, init: RequestInit = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) throw new Error("Source timed out. Please retry.");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export function requestCache<T>(limit: number, ttl: number, cacheable: (data: T) => boolean) {
  const entries = new Map<string, { data: T; expires: number }>();
  const pending = new Map<string, Promise<T>>();

  return (key: string, load: () => Promise<T>, refresh = false): Promise<T> => {
    const running = pending.get(key);
    if (running) return running;
    const hit = entries.get(key);
    if (!refresh && hit && hit.expires > Date.now()) return Promise.resolve(hit.data);

    const task = load().then(data => {
      if (cacheable(data)) {
        entries.delete(key);
        entries.set(key, { data, expires: Date.now() + ttl });
        if (entries.size > limit) entries.delete(entries.keys().next().value!);
      }
      return data;
    }).finally(() => pending.delete(key));
    pending.set(key, task);
    return task;
  };
}
