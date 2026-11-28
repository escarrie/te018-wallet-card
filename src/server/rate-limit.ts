import "server-only";

/**
 * Limitation simple des tentatives (mémoire du process — une seule instance de l'app).
 * Fenêtre glissante : `max` tentatives par `windowMs` et par clé.
 */
const buckets = new Map<string, number[]>();

export function checkRateLimit(key: string, { max = 8, windowMs = 10 * 60 * 1000 } = {}) {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= max) {
    buckets.set(key, hits);
    const retryAfterMs = windowMs - (now - hits[0]);
    return { allowed: false as const, retryAfterSeconds: Math.ceil(retryAfterMs / 1000) };
  }
  hits.push(now);
  buckets.set(key, hits);
  return { allowed: true as const };
}

export function resetRateLimit(key: string) {
  buckets.delete(key);
}
