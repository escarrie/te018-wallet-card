/** Limiteur de débit en mémoire (fenêtre glissante simplifiée par clé, ex. IP). Suffit avec une seule instance. */
export class RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly maxKeys = 10_000,
  ) {}

  /** `true` si la requête est acceptée (et comptée). */
  take(key: string, now = Date.now()): boolean {
    const from = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > from);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.delete(key); // réinsertion : la Map garde l'ordre d'utilisation (purge des plus anciennes)
    this.hits.set(key, recent);
    if (this.hits.size > this.maxKeys) this.hits.delete(this.hits.keys().next().value!);
    return true;
  }
}

/** IP du client derrière le reverse proxy (premier élément de X-Forwarded-For), sinon X-Real-IP. */
export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "inconnue";
}
