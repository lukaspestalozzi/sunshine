/**
 * The shell: moving between screens (UI-2, WEB-9), the top card (MAP-14, ABOUT-1, UI-50) and the
 * start view (MAP-5, DOM-4).
 */
import { signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import { ATTRIBUTION_SHOWN_MS, createTopCard } from '../../../src/app/attribution';
import {
  ALPS_OVERVIEW,
  metresPerPt,
  offsetFromCentre,
  positionAtOffset,
  startView,
  storedView,
} from '../../../src/app/camera';
import { createNavigation } from '../../../src/app/navigation';
import type { HistoryPort } from '../../../src/ports/device';
import { simTime } from '../helpers';

/** The browser's history of one tab: entries, a current index, popstate on a later task. */
class FakeHistory implements HistoryPort {
  entries: unknown[];
  index = 0;
  private listeners = new Set<(state: unknown) => void>();

  constructor(initial: unknown = null) {
    this.entries = [initial];
  }

  push(state: unknown): void {
    this.entries = [...this.entries.slice(0, this.index + 1), state];
    this.index++;
  }
  replace(state: unknown): void {
    this.entries[this.index] = state;
  }
  back(): void {
    this.go(-1);
  }
  go(delta: number): void {
    const target = this.index + delta;
    if (target < 0 || target >= this.entries.length) return;
    setImmediate(() => {
      this.index = target;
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
}

describe('navigation (UI-2, WEB-9)', () => {
  it('opens only the pages UI-2 allows, each with a history entry', () => {
    const { work } = simTime();
    const history = new FakeHistory();
    const nav = createNavigation(history, work, 'L1');
    nav.open('custom-resolution');
    expect(nav.stack.value).toEqual([]);
    nav.open('settings');
    nav.open('search');
    nav.open('custom-resolution');
    expect(nav.stack.value).toEqual(['settings', 'custom-resolution']);
    expect(history.entries).toHaveLength(3);
  });

  it('goes back through the history: the back arrow and the browser back do the same', async () => {
    const { work, idle } = simTime();
    const history = new FakeHistory();
    const nav = createNavigation(history, work, 'L1');
    const left: string[] = [];
    nav.onLeave('custom-resolution', () => left.push('custom-resolution'));
    nav.onLeave('settings', () => left.push('settings'));
    nav.open('settings');
    nav.open('custom-resolution');
    nav.back();
    // The back is work until the browser's popstate arrives.
    expect(work.labels()).toEqual(['navigation: back']);
    await idle();
    expect(nav.stack.value).toEqual(['settings']);
    history.back();
    await idle();
    expect(nav.stack.value).toEqual([]);
    expect(left).toEqual(['custom-resolution', 'settings']);
    // Back on the map screen opens no page.
    nav.back();
    await idle();
    expect(nav.stack.value).toEqual([]);
  });

  it('starts every page load on the map screen; entries of an earlier load count as the map screen', async () => {
    const { work, idle } = simTime();
    const history = new FakeHistory();
    const first = createNavigation(history, work, 'L1');
    first.open('settings');
    // A reload on the Settings page: a new launch in the same tab.
    const second = createNavigation(history, work, 'L2');
    expect(second.stack.value).toEqual([]);
    history.back();
    await idle();
    expect(second.stack.value).toEqual([]);
    history.go(1);
    await idle();
    expect(second.stack.value).toEqual([]);
  });

  it('runs the map handlers when a page replaces the map screen (MAP-6)', () => {
    const { work } = simTime();
    const nav = createNavigation(new FakeHistory(), work, 'L1');
    let stored = 0;
    nav.onLeaveMap(() => stored++);
    nav.open('search');
    expect(stored).toBe(1);
  });
});

describe('the top card (MAP-14, ABOUT-1, UI-50)', () => {
  function card(dismissed: boolean) {
    const t = simTime();
    const hintDismissed = signal(dismissed);
    const sunShade = signal(false);
    const top = createTopCard({
      clock: t.clock,
      hintDismissed,
      setHintDismissed: () => (hintDismissed.value = true),
      sunShadeSelected: sunShade,
    });
    return { ...t, top, hintDismissed, sunShade };
  }

  it('shows the hint in place of the card until Got it, then the attribution button', () => {
    const { top } = card(false);
    expect([top.hintShown.value, top.cardShown.value, top.buttonShown.value]).toEqual([true, false, false]);
    top.dismissHint();
    expect([top.hintShown.value, top.cardShown.value, top.buttonShown.value]).toEqual([false, false, true]);
  });

  it('shows the card at launch and collapses it 5 s of S later, or at the first map gesture', async () => {
    const { top, advance } = card(true);
    expect(top.cardShown.value).toBe(true);
    await advance(ATTRIBUTION_SHOWN_MS - 1);
    expect(top.cardShown.value).toBe(true);
    await advance(1);
    expect([top.cardShown.value, top.buttonShown.value]).toEqual([false, true]);
    top.expand();
    expect(top.cardShown.value).toBe(true);
    top.mapGesture();
    expect(top.buttonShown.value).toBe(true);
  });

  it('hides the hint while Sun & shade is selected and shows it again with Off', () => {
    const { top, sunShade } = card(false);
    sunShade.value = true;
    expect([top.hintShown.value, top.cardShown.value]).toEqual([false, true]);
    sunShade.value = false;
    expect(top.hintShown.value).toBe(true);
  });

  it('D18: counts the card from the launch also while the hint holds its lines', async () => {
    // MAP-14's example: a pan, then `Sun & shade`: the attribution button.
    const panned = card(false);
    panned.top.mapGesture();
    panned.sunShade.value = true;
    expect([panned.top.cardShown.value, panned.top.buttonShown.value]).toEqual([false, true]);
    // Without a gesture, the card is shown until 5 s after the launch.
    const waited = card(false);
    await waited.advance(ATTRIBUTION_SHOWN_MS - 1);
    waited.sunShade.value = true;
    expect(waited.top.cardShown.value).toBe(true);
    await waited.advance(1);
    expect([waited.top.cardShown.value, waited.top.buttonShown.value]).toEqual([false, true]);
  });
});

describe('the start view and the projection (MAP-5, DOM-4, DOM-5)', () => {
  it('starts at the last view, or the Alps overview', () => {
    const last = { lat: 46.6863, lon: 7.8632, zoom: 12 };
    expect(startView('Last view', last)).toEqual(last);
    expect(startView('Last view', null)).toEqual(ALPS_OVERVIEW);
    expect(startView('Alps overview', last)).toEqual(ALPS_OVERVIEW);
    expect(startView('My location', last)).toEqual(last);
    expect(ALPS_OVERVIEW).toEqual({ lat: 46.8182, lon: 8.2275, zoom: 10 });
    expect(startView('Last view', { lat: 89, lon: 0, zoom: 5 }).lat).toBeCloseTo(85.0511287798, 9);
    expect(storedView({ lat: 1, lon: 367.5, zoom: 5 }).lon).toBeCloseTo(7.5, 12);
    expect(storedView(ALPS_OVERVIEW)).toEqual(ALPS_OVERVIEW);
  });

  it('DOM-5: at map zoom 12, 100 pt along a parallel are 0.01717° of longitude', () => {
    const view = { lat: 46.6863, lon: 7.8632, zoom: 12 };
    const p = positionAtOffset(view, 100, 0);
    expect(p.lon - view.lon).toBeCloseTo(0.01717, 5);
    const back = offsetFromCentre(view, p);
    expect(back.x).toBeCloseTo(100, 9);
    expect(back.y).toBeCloseTo(0, 9);
    expect(metresPerPt(12, 0)).toBeCloseTo((2 * Math.PI * 6_371_000) / (512 * 4096), 9);
  });
});
