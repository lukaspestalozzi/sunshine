// "No request reaches the network" (spec/cases/README.md 2.4, QA-6): a case that tries has failed
// (README 2.8). Trust-critical (QA-8).

/**
 * Replaces this thread's `fetch` by one that answers nothing and remembers what was asked for.
 * The case's worker thread calls it before the case runs.
 */
export function refuseNetwork(): { readonly reached: readonly string[]; restore(): void } {
  const reached: string[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (input: unknown): Promise<never> => {
    const address =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : String((input as { url?: unknown } | null)?.url ?? input);
    reached.push(address);
    return Promise.reject(new Error(`a case reaches no network (QA-6): ${address}`));
  };
  return {
    reached,
    restore() {
      globalThis.fetch = original;
    },
  };
}
