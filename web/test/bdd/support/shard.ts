/**
 * The sharding of the web scenarios (change speed-up-ci-scenarios), a Playwright reporter that
 * prints nothing. Playwright's own `--shard=i/n` cuts the list of tests into n consecutive pieces,
 * so the slow features end up in one shard. This reporter deals the tests out in turn instead:
 * test k of the full list (0-based) runs in shard k mod n + 1. Every shard computes the same full
 * list, so every test runs in exactly one shard; the report check proves it (TEST-7).
 *
 * It takes over only a sharded run in which every test may run in any worker (the project
 * `functional` is fully parallel); otherwise Playwright shards as usual. Without this reporter (a
 * `--reporter` option on the command line replaces the configured ones) Playwright's own sharding
 * applies, which also runs every test once.
 */
import type { FullConfig, Reporter, Suite, TestCase, TestRun } from '@playwright/test/reporter';

/** The tests of `tests` that do not belong to shard `current` of `total` (1-based): test k belongs
 *  to shard k mod total + 1. */
export function outsideShard<T>(tests: readonly T[], shard: { current: number; total: number }): T[] {
  return tests.filter((_, k) => (k % shard.total) + 1 !== shard.current);
}

export default class DealtShards implements Reporter {
  printsToStdio(): boolean {
    return false;
  }

  async preprocess({ config, suite, testRun }: { config: FullConfig; suite: Suite; testRun: TestRun }): Promise<void> {
    const shard = config.shard;
    if (!shard) return;
    const tests: TestCase[] = suite.allTests();
    if (!tests.every((t) => testRun.mode(t.parent) === 'parallel')) return;
    testRun.skipSharding();
    for (const t of outsideShard(tests, shard)) testRun.exclude(t);
  }
}
