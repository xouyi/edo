/** Fixed-window in-memory limiter, one counter per key id. Good enough for a single instance. */
export function createRateLimiter(limit: number, windowMs: number, now: () => number = Date.now) {
  const hits = new Map<string, { start: number; count: number }>()
  return function check(id: string): { ok: boolean; retryAfterSec: number } {
    const t = now()
    const h = hits.get(id)
    if (!h || t - h.start >= windowMs) {
      hits.set(id, { start: t, count: 1 })
      if (hits.size > 10_000) for (const [k, v] of hits) if (t - v.start >= windowMs) hits.delete(k)
      return { ok: true, retryAfterSec: 0 }
    }
    h.count++
    return h.count <= limit ? { ok: true, retryAfterSec: 0 } : { ok: false, retryAfterSec: Math.ceil((h.start + windowMs - t) / 1000) }
  }
}
