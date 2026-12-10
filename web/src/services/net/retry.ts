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
 */
export class FailureMemory {
  private readonly failed = new Set<string>();

  record(key: string, purpose: string, epoch: number): void {
    this.failed.add(`${purpose}#${epoch}#${key}`);
  }

  hasFailed(key: string, purpose: string, epoch: number): boolean {
    return this.failed.has(`${purpose}#${epoch}#${key}`);
  }

  /** The network returned: every tile may be requested again. */
  clear(): void {
    this.failed.clear();
  }
}
