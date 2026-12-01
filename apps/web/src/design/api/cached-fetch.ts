type CacheEntry = {
  expiresAt: number;
  value: unknown;
};

const memory = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();

const DEFAULT_TTL_MS = 20_000;

const TTL_BY_PREFIX: { prefix: string; ttl: number }[] = [
  { prefix: '/api/profile/me', ttl: 60_000 },
  { prefix: '/api/circles', ttl: 45_000 },
  { prefix: '/api/connections/welcome', ttl: 30_000 },
  { prefix: '/api/connections', ttl: 30_000 },
  { prefix: '/api/notifications/unread-count', ttl: 20_000 },
  { prefix: '/api/conversations/unread-count', ttl: 20_000 },
  { prefix: '/api/events', ttl: 60_000 },
  { prefix: '/api/resources', ttl: 60_000 },
  { prefix: '/api/wellness/checkins', ttl: 30_000 },
  { prefix: '/api/feed', ttl: 12_000 },
];

function ttlFor(url: string) {
  const path = url.split('?')[0] ?? url;
  for (const rule of TTL_BY_PREFIX) {
    if (path === rule.prefix || path.startsWith(`${rule.prefix}/`) || path.startsWith(`${rule.prefix}?`)) {
      return rule.ttl;
    }
    if (path.startsWith(rule.prefix)) return rule.ttl;
  }
  return DEFAULT_TTL_MS;
}

/** Drop cached GETs (optionally by URL prefix). */
export function invalidateApiCache(match?: string | RegExp) {
  if (!match) {
    memory.clear();
    return;
  }
  for (const key of [...memory.keys()]) {
    const hit = typeof match === 'string' ? key.includes(match) : match.test(key);
    if (hit) memory.delete(key);
  }
}

/**
 * GET with in-flight coalescing + short TTL memory cache.
 * Concurrent identical URLs share one network request.
 */
export async function cachedGet<T>(
  url: string,
  options?: { ttlMs?: number; force?: boolean; fallback?: T | null },
): Promise<T | null> {
  const fallback = options?.fallback ?? null;
  const now = Date.now();

  if (!options?.force) {
    const cached = memory.get(url);
    if (cached && cached.expiresAt > now) {
      return cached.value as T;
    }
    const pending = inflight.get(url);
    if (pending) {
      try {
        return (await pending) as T;
      } catch {
        return fallback;
      }
    }
  }

  const request = (async () => {
    const response = await fetch(url, { credentials: 'same-origin' });
    if (!response.ok) {
      throw new Error(`cachedGet failed: ${response.status} ${url}`);
    }
    const value = (await response.json()) as T;
    memory.set(url, {
      value,
      expiresAt: Date.now() + (options?.ttlMs ?? ttlFor(url)),
    });
    return value;
  })();

  inflight.set(url, request);
  try {
    return await request;
  } catch {
    return fallback;
  } finally {
    inflight.delete(url);
  }
}

/** Prefetch without blocking the caller. */
export function prefetchGet(url: string) {
  void cachedGet(url);
}
