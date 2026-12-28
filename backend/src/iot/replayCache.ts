export interface IReplayCache {
  checkAndStore(key: string, ttlSec: number, nowEpochSec?: number): boolean;
  clear(): void;
}

/**
 * Cache anti-rejeu borné en mémoire (TTL 600s par défaut).
 * Retourne `true` si la clé est nouvelle et enregistrée, `false` si déjà consommée (rejeu).
 */
export class InMemoryReplayCache implements IReplayCache {
  private readonly entries = new Map<string, number>();
  private readonly maxEntries: number;

  constructor(maxEntries = 100_000) {
    this.maxEntries = maxEntries;
  }

  public checkAndStore(
    key: string,
    ttlSec: number,
    nowEpochSec: number = Math.floor(Date.now() / 1000),
  ): boolean {
    this.purgeExpired(nowEpochSec);

    const existingExp = this.entries.get(key);
    if (existingExp !== undefined && existingExp > nowEpochSec) {
      return false;
    }

    if (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey !== undefined) {
        this.entries.delete(oldestKey);
      }
    }

    this.entries.set(key, nowEpochSec + ttlSec);
    return true;
  }

  public clear(): void {
    this.entries.clear();
  }

  private purgeExpired(nowEpochSec: number): void {
    for (const [key, expiresAt] of this.entries) {
      if (expiresAt <= nowEpochSec) {
        this.entries.delete(key);
      }
    }
  }
}
