/**
 * NET-10: when a failed request may be sent again.
 */

/**
 * Map tiles for browsing: a failed tile that is still needed is requested again after a back-off of
 * at least 1 s that grows with repeated failures and never shrinks (NET-10). The n-th failure in a
 * row waits min(maxMs, firstMs · 2^(n−1)) from the failure (architecture §11 D12: 1 s doubling up to
 * 64 s). Because NET-5, WEB-22 and NET-11 may delay a retry beyond its back-off, the next retry also
 * waits at least as long after its predecessor's sending as that one waited after the sending before
 * it, so the gaps between the sendings never shrink either.
 */
export class RetryBackoff<K> {
  private readonly tiles = new Map<K, { failures: number; lastSentAt: number; lastGap: number; retryAt: number }>();

  constructor(
    private readonly firstMs = 1000,
    private readonly maxMs = 64_000,
  ) {}

  /** Records a failure of the request sent at `sentAt`, known at `failedAt`; returns the earliest
   *  instant of S at which it may be sent again. */
  failed(key: K, sentAt: number, failedAt: number): number {
    const previous = this.tiles.get(key);
    const failures = (previous?.failures ?? 0) + 1;
    const lastGap = previous === undefined ? 0 : Math.max(previous.lastGap, sentAt - previous.lastSentAt);
    const backoff = Math.min(this.maxMs, this.firstMs * 2 ** (failures - 1));
    const retryAt = Math.max(failedAt + backoff, sentAt + lastGap);
    this.tiles.set(key, { failures, lastSentAt: sentAt, lastGap, retryAt });
    return retryAt;
  }

  /** The earliest instant of S of the next retry, or null without a recorded failure. */
  retryAt(key: K): number | null {
    return this.tiles.get(key)?.retryAt ?? null;
  }

  /** The request succeeded, or is needed anew (the map moved, the network returned): start over. */
  forget(key: K): void {
    this.tiles.delete(key);
  }

  clear(): void {
    this.tiles.clear();
  }
}

/**
 * Elevation tiles for browsing: a failed tile is not requested again for the same need until the
 * need changes or the network connection returns (NET-10, ELEV-11, HOR-10). A need is a purpose
 * (altitude, horizon, overlay) and its epoch, which the caller increments when the camera rests on
 * another location or area, or when the network returns.
 *
 * Epochs only grow, and a need's computations are abandoned when the next one starts, so only the
 * failures of the latest `keptEpochs` epochs of each purpose are kept, and at most `maxFailures` in
 * all (the oldest needs leave first): the memory stays bounded in a long page load (review B24).
 */
export class FailureMemory {
  /** The failed tiles of each need (`purpose#epoch`), the oldest need first. */
  private readonly byNeed = new Map<string, { readonly purpose: string; readonly epoch: number; keys: Set<string> }>();
  private count = 0;

  constructor(
    private readonly keptEpochs = 4,
    private readonly maxFailures = 4096,
  ) {}

  record(key: string, purpose: string, epoch: number): void {
    const need = `${purpose}#${epoch}`;
    let entry = this.byNeed.get(need);
    if (entry === undefined) {
      entry = { purpose, epoch, keys: new Set() };
      this.byNeed.set(need, entry);
    }
    if (entry.keys.has(key)) return;
    entry.keys.add(key);
    this.count++;
    for (const [n, other] of this.byNeed) {
      if (other.purpose === purpose && other.epoch <= epoch - this.keptEpochs) this.drop(n);
    }
    for (const n of this.byNeed.keys()) {
      if (this.count <= this.maxFailures) break;
      if (n !== need) this.drop(n);
    }
  }

  hasFailed(key: string, purpose: string, epoch: number): boolean {
    return this.byNeed.get(`${purpose}#${epoch}`)?.keys.has(key) ?? false;
  }

  /** The failures kept now. */
  size(): number {
    return this.count;
  }

  /** The network returned: every tile may be requested again. */
  clear(): void {
    this.byNeed.clear();
    this.count = 0;
  }

  private drop(need: string): void {
    const entry = this.byNeed.get(need);
    if (entry === undefined) return;
    this.count -= entry.keys.size;
    this.byNeed.delete(need);
  }
}
