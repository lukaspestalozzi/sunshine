// The busy tracker (D5.1): what the app is doing that needs no S and no server (5.2).

import type { Busy } from './types.ts';

export interface BusyTracker extends Busy {
  /** Calls `fn` after every change of the count. Returns the unsubscribe. */
  onChange(fn: () => void): () => void;
}

export function createBusy(): BusyTracker {
  const active = new Map<number, string>();
  const listeners = new Set<() => void>();
  let nextToken = 0;
  const changed = (): void => {
    for (const fn of [...listeners]) fn();
  };
  const begin = (label: string): (() => void) => {
    const token = nextToken++;
    active.set(token, label);
    changed();
    return () => {
      if (active.delete(token)) changed();
    };
  };
  return {
    begin,
    during<T>(label: string, work: Promise<T>): Promise<T> {
      const end = begin(label);
      return work.then(
        (value) => {
          end();
          return value;
        },
        (error: unknown) => {
          end();
          throw error;
        },
      );
    },
    count: () => active.size,
    labels(): string[] {
      const counts = new Map<string, number>();
      for (const label of active.values()) counts.set(label, (counts.get(label) ?? 0) + 1);
      return [...counts]
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([label, n]) => (n === 1 ? label : `${label} (${n})`));
    },
    onChange(fn: () => void): () => void {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}
