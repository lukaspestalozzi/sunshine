/**
 * Places the map screen's floating elements (ui/layout.ts) in the DOM: it measures the window, its
 * safe-area insets and the elements' natural heights, computes the layout and writes the `top` of
 * the items below row 2, the heights of the elements that give way, and where the items above the
 * panel end (`--top-bottom`, from which the styles take the panel's room).
 *
 * Which layout is shown and the columns' edges and widths are the page's styles' (map-screen.css,
 * UI-13): the browser applies them as soon as the window changes, before any event reaches this
 * controller, so the frame never shows one layout's columns in another's window. The controller
 * reads the layout the styles chose (`--wide`) and lays out the heights in it.
 *
 * Protocol of the slots (`[data-slot]` children of `.floating`): a slot's first element child is the
 * floating element with its test id. The controller sets the slot's top; on a giving-way element
 * (`status`, `card`, `debug`) it sets `max-height` (the element scrolls, the debug box cuts lines
 * off) and hides the slot (`data-giveway="hidden"`, visibility only, so the element keeps its state
 * and its measure). The panel slot is a flex column whose `max-height` is the panel's room; the
 * panel (`#sun-panel`) shrinks into it and scrolls its own content below its pinned first child.
 *
 * It runs again at once after any change of the floating elements' DOM (a mutation observer: within
 * the same task as the render), at a resize of the window and of the elements (on a task of its
 * own, holding a work token, so that a size change made here never re-enters a resize observer's
 * delivery), and when fonts finish loading.
 */
import type { Work } from '../../ports/work';
import type { Flexible, Layout, Place } from '../layout';
import { computeLayout } from '../layout';

export interface LayoutSlots {
  readonly screen: HTMLElement;
  readonly safeArea: HTMLElement;
  readonly floating: HTMLElement;
}

type SlotName = 'row1' | 'toggle' | 'status' | 'notice' | 'card' | 'debug' | 'panel';

/** UI-18: the panel keeps at least its pinned row and this much of the rest when it gives way. */
const PANEL_MIN_CONTENT = 24;

function slot(floating: HTMLElement, name: SlotName): HTMLElement | null {
  return floating.querySelector<HTMLElement>(`[data-slot="${name}"]`);
}

function content(el: HTMLElement | null): HTMLElement | null {
  const child = el?.firstElementChild;
  return child instanceof HTMLElement ? child : null;
}

/** The height of an element with every scrolling part of it unrolled. */
export function naturalHeight(el: HTMLElement): number {
  let extra = 0;
  const visit = (node: Element) => {
    if (node instanceof HTMLElement && node.scrollHeight > node.clientHeight + 0.5) {
      const overflow = getComputedStyle(node).overflowY;
      if (overflow !== 'visible' && overflow !== 'clip') extra += node.scrollHeight - node.clientHeight;
    }
    for (const child of node.children) visit(child);
  };
  visit(el);
  return el.getBoundingClientRect().height + extra;
}

/** The height of an element showing only the first line of its content (UI-14: "one line"). */
export function oneLineHeight(el: HTMLElement): number {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => ((node.textContent ?? '').trim() === '' ? NodeFilter.FILTER_SKIP : NodeFilter.FILTER_ACCEPT),
  });
  const text = walker.nextNode();
  const natural = naturalHeight(el);
  if (text === null || text.parentElement === null) return natural;
  const range = document.createRange();
  range.selectNodeContents(text);
  const first = range.getClientRects()[0];
  if (first === undefined) return natural;
  const style = getComputedStyle(text.parentElement);
  const fontSize = parseFloat(style.fontSize) || 16;
  const lineHeight = parseFloat(style.lineHeight) || fontSize * 1.2;
  // The glyphs' box sits in the middle of the line box (half-leading on each side).
  const lineBottom = first.top + (first.height + lineHeight) / 2;
  const box = el.getBoundingClientRect();
  const own = getComputedStyle(el);
  const bottomInset = (parseFloat(own.paddingBottom) || 0) + (parseFloat(own.borderBottomWidth) || 0);
  return Math.min(natural, Math.ceil(lineBottom - box.top + el.scrollTop + bottomInset));
}

export class LayoutController {
  private readonly mutations: MutationObserver;
  private readonly resizes: ResizeObserver;
  private readonly observed = new Set<Element>();
  private pending: (() => void) | null = null;
  private disposed = false;
  private readonly onWindowResize = () => this.update();
  private readonly onFonts = () => this.schedule();
  /** The last layout applied. */
  layout: Layout | null = null;

  constructor(
    private readonly slots: LayoutSlots,
    private readonly work: Work,
  ) {
    this.mutations = new MutationObserver(() => this.update());
    this.mutations.observe(slots.floating, { subtree: true, childList: true, characterData: true, attributes: true });
    // The e2e build sets the insets as inline custom properties of the root (step 44).
    this.mutations.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    this.resizes = new ResizeObserver(() => this.schedule());
    this.resizes.observe(slots.screen);
    window.addEventListener('resize', this.onWindowResize);
    document.fonts.addEventListener('loadingdone', this.onFonts);
  }

  dispose(): void {
    this.disposed = true;
    this.mutations.disconnect();
    this.resizes.disconnect();
    window.removeEventListener('resize', this.onWindowResize);
    document.fonts.removeEventListener('loadingdone', this.onFonts);
    this.pending?.();
  }

  /** Runs the layout on a task of its own, holding a work token until it has run. */
  schedule(): void {
    if (this.pending !== null || this.disposed) return;
    const end = this.work.begin('ui: layout');
    const channel = new MessageChannel();
    this.pending = () => {
      channel.port1.close();
      this.pending = null;
      end();
    };
    channel.port1.onmessage = () => {
      this.pending?.();
      this.update();
    };
    channel.port2.postMessage(null);
  }

  update(): void {
    if (this.disposed) return;
    this.apply();
    // The mutations of the styles written here are not changes to lay out again.
    this.mutations.takeRecords();
  }

  private apply(): void {
    const { screen, safeArea, floating } = this.slots;
    const box = screen.getBoundingClientRect();
    const w = box.width;
    const h = box.height;
    if (w <= 0 || h <= 0) return;
    const safe = safeArea.getBoundingClientRect();
    const insets = {
      top: Math.max(0, safe.top - box.top),
      bottom: Math.max(0, box.bottom - safe.bottom),
      left: Math.max(0, safe.left - box.left),
      right: Math.max(0, box.right - safe.right),
    };
    // UI-13 as the styles decided it (map-screen.css), so that the heights fit the columns shown.
    const kind = getComputedStyle(screen).getPropertyValue('--wide').trim() === '1' ? 'wide' : 'compact';
    if (screen.dataset.layout !== kind) screen.dataset.layout = kind;

    const el = (name: SlotName) => slot(floating, name);
    const row1 = el('row1');
    const toggle = el('toggle');
    const status = el('status');
    const notice = el('notice');
    const card = el('card');
    const debug = el('debug');
    const panel = el('panel');
    if (row1 === null || toggle === null || status === null || notice === null || card === null || debug === null) {
      return;
    }
    if (panel === null) return;
    // The natural heights count what the last layout's heights scroll or cut off (naturalHeight), so
    // that measuring needs no style change.
    this.observe([row1, toggle, status, notice, card, debug, panel]);

    const flexible = (s: HTMLElement): Flexible | null => {
      const c = content(s);
      return c === null ? null : { natural: naturalHeight(c), min: oneLineHeight(c) };
    };
    const sunPanel = panel.querySelector<HTMLElement>(':scope > [data-testid="sun-panel"]');
    const panelNatural = sunPanel === null ? 0 : naturalHeight(sunPanel);
    const pinned = sunPanel?.firstElementChild;
    const panelMin =
      sunPanel === null || !(pinned instanceof HTMLElement)
        ? panelNatural
        : Math.min(
            panelNatural,
            pinned.getBoundingClientRect().bottom - sunPanel.getBoundingClientRect().top + PANEL_MIN_CONTENT,
          );

    const noticeContent = content(notice);
    const row1Height = row1.getBoundingClientRect().height;
    this.writeProperty(screen, '--row1-height', `${row1Height}px`);
    const layout = computeLayout({
      w,
      h,
      insets,
      kind,
      row1: row1Height,
      toggle: content(toggle)?.getBoundingClientRect().height ?? 0,
      notice: noticeContent === null ? null : noticeContent.getBoundingClientRect().height,
      status: flexible(status),
      card: flexible(card),
      debug: flexible(debug),
      panel: { natural: panelNatural, min: panelMin },
    });
    this.layout = layout;

    // Row 1 and the toggle: their places are the styles' (they keep their size, UI-14).
    this.place(notice, layout.notice);
    this.place(status, layout.status);
    this.place(card, layout.card);
    this.place(debug, layout.debug);

    // The panel's edges and room are the styles'; they take the bottom of the items above it.
    this.writeProperty(screen, '--top-bottom', `${layout.topBottom}px`);
    // WEB-11, UI-38: the focused map's ring runs around the part of the map that the docked panel
    // leaves visible (map.css).
    const sunPanelTop = sunPanel?.getBoundingClientRect().top ?? box.bottom;
    const covered = kind === 'compact' ? Math.max(0, Math.ceil(box.bottom - sunPanelTop)) : 0;
    this.writeProperty(screen, '--map-covered-bottom', `${covered}px`);
  }

  private place(s: HTMLElement, place: Place | null): void {
    if (place === null) {
      this.write(s, { top: '0px' });
      this.hide(s, false);
      return;
    }
    this.write(s, { top: `${place.y}px` });
    const c = content(s);
    if (c !== null && (s.dataset.slot === 'status' || s.dataset.slot === 'card' || s.dataset.slot === 'debug')) {
      this.write(c, { maxHeight: place.cut && place.shown ? `${place.height}px` : '' });
    }
    this.hide(s, !place.shown);
  }

  private hide(s: HTMLElement, hidden: boolean): void {
    if (hidden && s.dataset.giveway !== 'hidden') s.dataset.giveway = 'hidden';
    else if (!hidden && s.dataset.giveway !== undefined) delete s.dataset.giveway;
  }

  /** Writes inline styles, only where they change (so the mutation observer settles). */
  private write(el: HTMLElement, styles: Partial<Record<'top' | 'maxHeight', string>>) {
    const style = el.style;
    for (const [name, value] of Object.entries(styles) as [keyof typeof styles, string][]) {
      if (style[name] !== value) style[name] = value;
    }
  }

  /** Sets a custom property for the styles, only when it changes. */
  private writeProperty(el: HTMLElement, name: string, value: string) {
    if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value);
  }

  private observe(elements: readonly HTMLElement[]): void {
    for (const e of elements) {
      for (const target of [e, content(e)]) {
        if (target !== null && !this.observed.has(target)) {
          this.observed.add(target);
          this.resizes.observe(target);
        }
      }
    }
    const sunPanel = this.slots.floating.querySelector('[data-testid="sun-panel"]');
    if (sunPanel !== null && !this.observed.has(sunPanel)) {
      this.observed.add(sunPanel);
      this.resizes.observe(sunPanel);
    }
  }
}
