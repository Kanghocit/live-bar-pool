/** Sliding-window eventId deduplicator */
export class DedupCache {
  private seen = new Map<string, number>();
  private readonly ttlMs: number;
  private readonly maxSize: number;

  constructor(ttlMs = 120_000, maxSize = 5000) {
    this.ttlMs = ttlMs;
    this.maxSize = maxSize;
  }

  /** Returns true if this eventId was already seen (duplicate). */
  isDuplicate(eventId: string): boolean {
    this.gc();
    if (!eventId) return false;
    if (this.seen.has(eventId)) return true;
    this.seen.set(eventId, Date.now());
    if (this.seen.size > this.maxSize) {
      const first = this.seen.keys().next().value;
      if (first) this.seen.delete(first);
    }
    return false;
  }

  clear(): void {
    this.seen.clear();
  }

  size(): number {
    return this.seen.size;
  }

  private gc(): void {
    const cutoff = Date.now() - this.ttlMs;
    for (const [id, at] of this.seen) {
      if (at < cutoff) this.seen.delete(id);
      else break;
    }
  }
}
