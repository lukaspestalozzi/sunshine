/**
 * The browser's history moves that UI-2 does not list (UI-2, WEB-9, architecture §11 D59): after a
 * reload on a page, the first back on the map screen leaves the map screen's entries of the earlier
 * launch behind; a forward move never opens a page again.
 */
import { describe, expect, it } from 'vitest';
import { createNavigation } from '../../../src/app/navigation';
import type { HistoryPort } from '../../../src/ports/device';
import { simTime } from '../helpers';

/** One tab's history: entries, a current index and popstate on a later task, as a browser has. */
class TabHistory implements HistoryPort {
  entries: unknown[];
  index: number;
  /** The entries before the website's first one: another page of the browser. */
  readonly elsewhere: number;
  backs = 0;
  private listeners = new Set<(state: unknown) => void>();

  constructor() {
    this.entries = ['another site', null];
    this.index = 1;
    this.elsewhere = 1;
  }

  push(state: unknown): void {
    this.entries = [...this.entries.slice(0, this.index + 1), state];
    this.index++;
  }
  replace(state: unknown): void {
    this.entries[this.index] = state;
  }
  back(): void {
    this.backs++;
    this.go(-1);
  }
  go(delta: number): void {
    const target = this.index + delta;
    if (target < 0 || target >= this.entries.length) return;
    setImmediate(() => {
      this.index = target;
      // Another site's entry is another document: the page leaves, no popstate.
      if (target < this.elsewhere) return;
      for (const l of this.listeners) l(this.entries[target]);
    });
  }
  state(): unknown {
    return this.entries[this.index];
  }
  onPop(listener: (state: unknown) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  /** A reload: the page's listeners go with the page. */
  reload(): void {
    this.listeners.clear();
  }
}

describe('a reload on a page (WEB-9, UI-2)', () => {
  it('lets the first back on the map screen leave the website', async () => {
    const { work, idle } = simTime();
    const history = new TabHistory();
    const first = createNavigation(history, work, 'L1');
    first.open('settings');
    history.reload();
    const second = createNavigation(history, work, 'L2');
    expect(second.stack.value).toEqual([]);
    // The user presses the browser's back button on the map screen.
    history.back();
    await idle();
    await idle();
    expect(history.index).toBe(0);
    expect(second.stack.value).toEqual([]);
  });

  it('still closes a page of this launch first', async () => {
    const { work, idle } = simTime();
    const history = new TabHistory();
    const first = createNavigation(history, work, 'L1');
    first.open('settings');
    first.open('custom-resolution');
    history.reload();
    const second = createNavigation(history, work, 'L2');
    second.open('search');
    history.back();
    await idle();
    expect(second.stack.value).toEqual([]);
    expect(history.index).toBe(3);
    // The next back passes both entries of the earlier launch.
    history.back();
    await idle();
    await idle();
    await idle();
    expect(history.index).toBe(0);
  });
});

describe('a forward move (UI-2)', () => {
  it('opens no page again: the history goes back to the entry shown', async () => {
    const { work, idle } = simTime();
    const history = new TabHistory();
    const nav = createNavigation(history, work, 'L1');
    nav.open('settings');
    nav.open('custom-resolution');
    nav.back();
    await idle();
    nav.back();
    await idle();
    expect(nav.stack.value).toEqual([]);
    expect(history.index).toBe(1);
    // Forward by two entries at once (the browser's history menu), then by one.
    history.go(2);
    await idle();
    await idle();
    expect(nav.stack.value).toEqual([]);
    expect(history.index).toBe(1);
    history.go(1);
    await idle();
    await idle();
    expect(nav.stack.value).toEqual([]);
    expect(history.index).toBe(1);
    // A page opened again by its own way is shown as usual.
    nav.open('search');
    expect(nav.stack.value).toEqual(['search']);
  });

  it('into an entry of an earlier launch returns to the entry shown', async () => {
    const { work, idle } = simTime();
    const history = new TabHistory();
    const first = createNavigation(history, work, 'L1');
    first.open('settings');
    first.back();
    await idle();
    // A reload on the map screen, with the earlier launch's Settings entry after it.
    history.reload();
    const second = createNavigation(history, work, 'L2');
    history.go(1);
    await idle();
    await idle();
    expect(history.index).toBe(1);
    expect(second.stack.value).toEqual([]);
  });
});
