// `Keep screen on` on the website (SET-7): the browser's screen wake lock while the map screen is
// visible and the switch is on, requested again when the page becomes visible again.

interface Sentinel {
  released: boolean;
  release(): Promise<void>;
  addEventListener(type: 'release', l: () => void): void;
}

export function wakeLockAvailable(): boolean {
  return typeof navigator !== 'undefined' && 'wakeLock' in navigator && !!(navigator as { wakeLock?: unknown }).wakeLock;
}

export class WakeLock {
  private sentinel: Sentinel | null = null;
  private want = false;
  private pending = false;

  /** Holds the lock while `want` is true (map screen visible, switch on, page visible). */
  set(want: boolean): void {
    this.want = want;
    if (want) void this.acquire();
    else this.drop();
  }

  private async acquire(): Promise<void> {
    if (!wakeLockAvailable() || this.pending || (this.sentinel && !this.sentinel.released)) return;
    if (document.visibilityState !== 'visible') return;
    this.pending = true;
    try {
      const s = (await (navigator as unknown as { wakeLock: { request(t: 'screen'): Promise<Sentinel> } }).wakeLock.request('screen')) as Sentinel;
      this.sentinel = s;
      s.addEventListener('release', () => {
        if (this.sentinel === s) this.sentinel = null;
      });
      if (!this.want) this.drop();
    } catch {
      this.sentinel = null;
    } finally {
      this.pending = false;
    }
  }

  private drop(): void {
    const s = this.sentinel;
    this.sentinel = null;
    if (s && !s.released) void s.release().catch(() => {});
  }
}
