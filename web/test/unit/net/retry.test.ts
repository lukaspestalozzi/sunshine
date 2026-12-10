/** NET-10: the map tiles' back-off and the elevation tiles' failure memory. */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { FailureMemory, RetryBackoff } from '../../../src/services/net/retry';
import { pauseEnd, retryAfterInstant } from '../../../src/services/net/retry-after';

describe('NET-10 back-off of map tiles', () => {
  it('waits at least 1 s after the first failure and longer after each further one', () => {
    const backoff = new RetryBackoff<string>();
    let sent = 0;
    const waits: number[] = [];
    for (let i = 0; i < 10; i++) {
      const retryAt = backoff.failed('13/4274/2891', sent, sent);
      waits.push(retryAt - sent);
      sent = retryAt;
    }
    expect(waits[0]).toBeGreaterThanOrEqual(1000);
    for (let i = 1; i < waits.length; i++) expect(waits[i]).toBeGreaterThanOrEqual(waits[i - 1] as number);
    expect(waits.slice(0, 7)).toEqual([1000, 2000, 4000, 8000, 16_000, 32_000, 64_000]);
  });

  it('never lets the gaps between sendings shrink, whatever delays the sendings and the failures', () => {
    // Each round: the answer takes `latency` after sending; the retry is sent `queue` after it may be.
    const round = fc.record({
      latency: fc.integer({ min: 0, max: 20_000 }),
      queue: fc.integer({ min: 0, max: 30_000 }),
    });
    fc.assert(
      fc.property(fc.array(round, { minLength: 2, maxLength: 30 }), (rounds) => {
        const backoff = new RetryBackoff<string>();
        const sendings: number[] = [0];
        for (const { latency, queue } of rounds) {
          const sentAt = sendings[sendings.length - 1] as number;
          const retryAt = backoff.failed('k', sentAt, sentAt + latency);
          expect(retryAt).toBeGreaterThanOrEqual(sentAt + latency + 1000);
          sendings.push(retryAt + queue);
        }
        for (let i = 2; i < sendings.length; i++) {
          const gap = (sendings[i] as number) - (sendings[i - 1] as number);
          const before = (sendings[i - 1] as number) - (sendings[i - 2] as number);
          expect(gap).toBeGreaterThanOrEqual(1000);
          expect(gap).toBeGreaterThanOrEqual(before);
        }
      }),
    );
  });

  it('starts over when the tile is needed anew', () => {
    const backoff = new RetryBackoff<string>();
    backoff.failed('k', 0, 0);
    backoff.failed('k', 1000, 1000);
    backoff.forget('k');
    expect(backoff.retryAt('k')).toBeNull();
    expect(backoff.failed('k', 5000, 5000)).toBe(6000);
  });
});

describe('NET-10 failure memory of elevation tiles', () => {
  it('refuses the same need until the need changes or the network returns', () => {
    const memory = new FailureMemory();
    memory.record('14/8549/5783', 'horizon', 1);
    expect(memory.hasFailed('14/8549/5783', 'horizon', 1)).toBe(true);
    expect(memory.hasFailed('14/8549/5783', 'horizon', 2)).toBe(false);
    expect(memory.hasFailed('14/8549/5783', 'overlay', 1)).toBe(false);
    memory.clear();
    expect(memory.hasFailed('14/8549/5783', 'horizon', 1)).toBe(false);
  });
});

describe('NET-11 Retry-After', () => {
  const now = Date.UTC(2025, 11, 21, 11, 0, 0);

  it('reads seconds and the three HTTP date forms', () => {
    expect(retryAfterInstant('30', now)).toBe(now + 30_000);
    expect(retryAfterInstant(' 0 ', now)).toBe(now);
    expect(retryAfterInstant('Sun, 21 Dec 2025 11:00:42 GMT', now)).toBe(now + 42_000);
    expect(retryAfterInstant('Sunday, 21-Dec-25 11:00:42 GMT', now)).toBe(now + 42_000);
    expect(retryAfterInstant('Sun Dec 21 11:00:42 2025', now)).not.toBeNull();
    expect(retryAfterInstant('-5', now)).toBeNull();
    expect(retryAfterInstant('soon', now)).toBeNull();
  });

  it('pauses after a 429 (5 s without Retry-After) and after a 503 with Retry-After only', () => {
    const none = new Map<string, string>();
    const thirty = new Map([['retry-after', '30']]);
    expect(pauseEnd(429, none, now)).toBe(now + 5000);
    expect(pauseEnd(429, thirty, now)).toBe(now + 30_000);
    expect(pauseEnd(503, none, now)).toBeNull();
    expect(pauseEnd(503, thirty, now)).toBe(now + 30_000);
    expect(pauseEnd(500, thirty, now)).toBeNull();
    expect(pauseEnd(200, thirty, now)).toBeNull();
    // A value that cannot be read counts as missing (architecture §11 D13).
    expect(pauseEnd(429, new Map([['retry-after', 'later']]), now)).toBe(now + 5000);
  });
});
