/**
 * Moving between the screens (UI-1, UI-2, WEB-9). The map screen is always there; pages stack on
 * it. Every opened page adds an entry to the browser's history at the same address, so that the
 * browser's back button is the platform back; the back arrow goes back through the history too, so
 * that both do the same thing (UI-2). Every page load is a launch on the map screen: an entry of an
 * earlier page load (a reload, history state kept by the browser) counts as the map screen.
 *
 * The browser moves through the history in ways UI-2 does not list (architecture §11 D60):
 * - Forward to an entry of this launch would open a page again without its opening (UI-2 lists no
 *   such way; the Search page would lack its area and keyboard): the history goes straight back to
 *   the entry that was shown.
 * - An entry of an earlier launch shows the map screen. Reached while the map screen is shown, it
 *   would change nothing, and the browser's back would seem to do nothing: the history moves on
 *   back, until an entry of this launch or another page of the browser. Reached by a forward from
 *   this launch's first entry (the only own entry with entries of an earlier launch after it), going
 *   back returns to that entry, as for a forward of this launch.
 */
import { signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import type { HistoryPort, Unsubscribe } from '../ports/device';
import type { Work } from '../ports/work';

export type Page = 'settings' | 'custom-resolution' | 'search';

/** UI-2: the pages each screen opens. */
const OPENS: Readonly<Record<Page | 'map', readonly Page[]>> = {
  map: ['settings', 'search'],
  settings: ['custom-resolution'],
  'custom-resolution': [],
  search: [],
};

interface HistoryEntry {
  readonly sunshine: string;
  readonly stack: readonly Page[];
}

export interface Navigation {
  /** The pages over the map screen, bottom first; empty: the map screen is shown. */
  readonly stack: ReadonlySignal<readonly Page[]>;
  /** Opens a page from the screen shown, if UI-2 allows it there. */
  open(page: Page): void;
  /** The back arrow, Escape on a page (WEB-11): as the browser's back button. */
  back(): void;
  /** Runs `fn` while `page` leaves, before the screen under it is shown (SET-12, SRCH-4). */
  onLeave(page: Page, fn: () => void): Unsubscribe;
  /** Runs `fn` before the map screen gives way to a page (MAP-6: the last view is stored). */
  onLeaveMap(fn: () => void): Unsubscribe;
}

function isEntry(state: unknown): state is HistoryEntry {
  return (
    typeof state === 'object' &&
    state !== null &&
    typeof (state as Record<string, unknown>).sunshine === 'string' &&
    Array.isArray((state as Record<string, unknown>).stack)
  );
}

export function createNavigation(history: HistoryPort, work: Work, launchId: string): Navigation {
  const stack = signal<readonly Page[]>([]);
  const leaveHandlers = new Map<Page, Set<() => void>>();
  const leaveMapHandlers = new Set<() => void>();
  let endBack: (() => void) | null = null;

  history.replace({ sunshine: launchId, stack: [] } satisfies HistoryEntry);

  function apply(target: readonly Page[]): void {
    const current = stack.value;
    let common = 0;
    while (common < current.length && common < target.length && current[common] === target[common]) common++;
    for (let i = current.length - 1; i >= common; i--) {
      for (const fn of [...(leaveHandlers.get(current[i] as Page) ?? [])]) fn();
    }
    if (current.length === 0 && target.length > 0) for (const fn of [...leaveMapHandlers]) fn();
    stack.value = target;
  }

  history.onPop((state) => {
    endBack?.();
    endBack = null;
    const current = stack.value;
    if (!isEntry(state) || state.sunshine !== launchId) {
      if (current.length === 0) {
        // The map screen stays: move on to where the browser's back would have shown a change. No
        // work is held for it: at the tab's first entry the browser does not move.
        history.back();
        return;
      }
      apply([]);
      return;
    }
    // Within a launch every entry holds one page more than the entry before it (a page is opened
    // only from the screen shown, and opening one drops the entries after it): a longer stack is
    // a forward move.
    if (state.stack.length > current.length) {
      endBack = work.begin('navigation: undo a forward move');
      history.go(current.length - state.stack.length);
      return;
    }
    apply(state.stack);
  });

  return {
    stack,
    open(page) {
      const current = stack.value;
      const from = current.length === 0 ? 'map' : (current[current.length - 1] as Page);
      if (!OPENS[from].includes(page)) return;
      const target = [...current, page];
      history.push({ sunshine: launchId, stack: target } satisfies HistoryEntry);
      apply(target);
    },
    back() {
      if (stack.value.length === 0) return;
      // The history moves on the browser's own time; the tests wait for its popstate (STEPS.md 5.2).
      endBack ??= work.begin('navigation: back');
      history.back();
    },
    onLeave(page, fn) {
      let set = leaveHandlers.get(page);
      if (set === undefined) leaveHandlers.set(page, (set = new Set()));
      set.add(fn);
      return () => set.delete(fn);
    },
    onLeaveMap(fn) {
      leaveMapHandlers.add(fn);
      return () => leaveMapHandlers.delete(fn);
    },
  };
}
