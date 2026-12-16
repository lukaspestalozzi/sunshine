// Pages, dialogs, history, back and Escape (VIEW-1 to VIEW-5, SITE-3, SITE-4; D4.10).
//
// The router keeps a stack of levels: the pages that are open, the last one on top, and at most one
// dialog above them. Each level is one history entry without an address of its own (SITE-3, step
// 121): opening a level adds an entry, and leaving it by the app's own back (the back arrow, `Cancel`,
// Escape) takes that entry away again, so that the browser's back always goes up exactly one level
// and, on the map, leaves the website (VIEW-2). The browser's back reaches the router as a `popstate`
// that the router did not ask for; it leaves the top level as `back` does.
//
// History calls run one after another: a `history.back()` of the app's own is in flight until its
// `popstate` has come, and a call made meanwhile waits for it. So the entries never get out of step
// with the levels, also when the user leaves and opens a page quickly.
//
// A page load is a launch (VIEW-5): the router starts on the map with no level open, whatever the
// history holds.

import { computed, type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';

export type PageId = 'map' | 'settings' | 'custom-resolution' | 'search';

/** A page that opens over the map. */
export type OpenPage = Exclude<PageId, 'map'>;

export interface Router {
  readonly page: ReadonlySignal<PageId>;
  /** Adds a history entry (SITE-3). */
  open(page: OpenPage): void;
  /** One level back: the open dialog, else the page (VIEW-2, SITE-4). The browser's back and Escape call it. */
  back(): void;
  /** VIEW-3 */
  backToMap(): void;
  /** At most one dialog; `id` is its test id. Opening adds a history entry; closing takes it away. */
  readonly dialog: ReadonlySignal<string | null>;
  openDialog(id: string): void;
  closeDialog(): void;
  /** CFG-1: `Custom resolution` applies when its page is left. */
  onLeave(page: PageId, fn: () => void): () => void;
  /** Added by package 18: the open pages, the lowest first; the last is `page`. Empty on the map. The shell
   *  keeps a page that another covers in place, hidden, so that it is as it was when the user comes back. */
  readonly pages?: ReadonlySignal<readonly OpenPage[]>;
}

type Level = { readonly kind: 'page'; readonly page: OpenPage } | { readonly kind: 'dialog'; readonly id: string };

export function createRouter(ctx: AppContext): Router {
  const history = ctx.platform.env.history;

  const levels = signal<readonly Level[]>([]);
  const pages = computed<readonly OpenPage[]>(() =>
    levels.value.flatMap((level) => (level.kind === 'page' ? [level.page] : [])),
  );
  const page = computed<PageId>(() => pages.value[pages.value.length - 1] ?? 'map');
  const dialog = computed<string | null>(() => {
    const top = levels.value[levels.value.length - 1];
    return top?.kind === 'dialog' ? top.id : null;
  });

  const leaveListeners = new Map<PageId, Set<() => void>>();
  const left = (gone: readonly Level[]): void => {
    // The highest level is left first.
    for (const level of [...gone].reverse()) {
      if (level.kind !== 'page') continue;
      for (const fn of [...(leaveListeners.get(level.page) ?? [])]) fn();
    }
  };

  // --- the history entries, one call at a time ---------------------------------------------------
  const queue: ('push' | 'back')[] = [];
  /** An own `history.back()` whose `popstate` has not come yet. */
  let backInFlight = false;
  const pump = (): void => {
    while (!backInFlight && queue.length > 0) {
      const call = queue.shift();
      if (call === 'push') history.push();
      else {
        backInFlight = true;
        history.back();
      }
    }
  };
  const addEntry = (): void => {
    queue.push('push');
    pump();
  };
  const removeEntries = (count: number): void => {
    for (let i = 0; i < count; i++) {
      // An entry that is still waiting to be added is simply not added.
      const pending = queue.lastIndexOf('push');
      if (pending >= 0) queue.splice(pending, 1);
      else queue.push('back');
    }
    pump();
  };

  history.onPop(() => {
    if (backInFlight) {
      // The app's own back has arrived.
      backInFlight = false;
      pump();
      return;
    }
    // The browser's back: its entry is gone already.
    const stack = levels.value;
    if (stack.length === 0) return;
    const gone = stack[stack.length - 1] as Level;
    levels.value = stack.slice(0, -1);
    left([gone]);
  });

  /** Leaves the top `count` levels and their entries. */
  const leave = (count: number): void => {
    const stack = levels.value;
    const n = Math.min(count, stack.length);
    if (n === 0) return;
    const gone = stack.slice(stack.length - n);
    levels.value = stack.slice(0, stack.length - n);
    removeEntries(n);
    left(gone);
  };

  const push = (level: Level): void => {
    levels.value = [...levels.value, level];
    addEntry();
  };

  return {
    page,
    pages,
    dialog,
    open(next: OpenPage): void {
      // A page opens from the map or from a page, never from under a dialog: the dialog is left first.
      if (dialog.value !== null) leave(1);
      if (page.value === next) return;
      push({ kind: 'page', page: next });
    },
    back(): void {
      leave(1);
    },
    backToMap(): void {
      leave(levels.value.length);
    },
    openDialog(id: string): void {
      const open = dialog.value;
      if (open === id) return;
      if (open !== null) {
        // At most one dialog: the new one takes the place, and the entry, of the old one.
        levels.value = [...levels.value.slice(0, -1), { kind: 'dialog', id }];
        return;
      }
      push({ kind: 'dialog', id });
    },
    closeDialog(): void {
      if (dialog.value !== null) leave(1);
    },
    onLeave(at: PageId, fn: () => void): () => void {
      let set = leaveListeners.get(at);
      if (set === undefined) {
        set = new Set();
        leaveListeners.set(at, set);
      }
      set.add(fn);
      return () => {
        leaveListeners.get(at)?.delete(fn);
      };
    },
  };
}
