/**
 * Places the map screen's floating elements (ui/layout.ts) in the DOM: it measures the window, its
 * safe-area insets and the elements' natural heights, computes the layout and writes each slot's
 * `left`, `top` and `width`, the heights of the elements that give way, and the panel's room.
 *
 * Protocol of the slots (`[data-slot]` children of `.floating`): a slot's first element child is the
 * floating element with its test id. The controller sets the slot's place; on a giving-way element
 * (`status`, `card`, `debug`) it sets `max-height` (the element scrolls, the debug box cuts lines
 * off) and hides the slot (`data-giveway="hidden"`, visibility only, so the element keeps its state
 * and its measure). The panel slot is a flex column whose `max-height` is the panel's room; the
 * panel (`#sun-panel`) shrinks into it and scrolls its own content below its pinned first child.
 *
 * It runs again at once after an element of a slot comes or goes or changes its class or `hidden`
 * (a mutation observer: within the same task as the render), at a resize of the window and of the
 * elements (on a task of its own, holding a work token, so that a size change made here never
 * re-enters a resize observer's delivery), and when fonts finish loading. A change of text or of
 * another attribute (the coordinates at every frame of a pan, the strip's steps) lays out nothing by
 * itself: when it changes a size, the resize observer sees it (review B17).
 *
 * Two parts of slots hold an element that may be empty: the notice slot holds the notice's live
 * region, with the notice inside it while one shows; the status slot holds the status card, marked
 * `data-idle` while it is only its empty live region (UI-46). Neither counts as an element then.
 *
 * Below PANEL_UNPIN_BELOW of room for its body, the panel's date/time row scrolls with the rest
 * (`data-unpinned` on the panel), so that a panel squeezed by a large text size stays usable
 * (WCAG 1.4.10; architecture G5).
 */
import type { Work } from '../../ports/work';
import type { Flexible, Layout, Place } from '../layout';
import { GAP, columns, computeLayout, mapCoveredBottom } from '../layout';

export interface LayoutSlots {
  readonly screen: HTMLElement;
  readonly safeArea: HTMLElement;
  readonly floating: HTMLElement;
}

type SlotName = 'row1' | 'toggle' | 'status' | 'notice' | 'card' | 'debug' | 'panel';

/** UI-18: the panel keeps at least its pinned row and this much of the rest when it gives way. */
const PANEL_MIN_CONTENT = 24;
/** G5: with less room than this below its pinned row, the panel scrolls as a whole. */
export const PANEL_UNPIN_BELOW = 96;

function slot(floating: HTMLElement, name: SlotName): HTMLElement | null {
  return floating.querySelector<HTMLElement>(`[data-slot="${name}"]`);
}

function content(el: HTMLElement | null): HTMLElement | null {
  const child = el?.firstElementChild;
  return child instanceof HTMLElement ? child : null;
}

/** The element a slot shows: none while its content is an idle placeholder (`data-idle`). */
function shown(el: HTMLElement | null): HTMLElement | null {
  const c = content(el);
  return c === null || c.dataset.idle !== undefined ? null : c;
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

/** The vertical padding of an element. */
function paddingOf(el: HTMLElement): number {
  const style = getComputedStyle(el);
  return (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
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
    /** G6: told whether the first-run hint has room, at each layout while the top card holds it. */
    private readonly onHintRoom?: (hasRoom: boolean) => void,
  ) {
    this.mutations = new MutationObserver(() => this.update());
    this.mutations.observe(slots.floating, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['class', 'hidden'],
    });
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
    const cols = columns(w, h, insets);
    if (screen.dataset.layout !== cols.kind) screen.dataset.layout = cols.kind;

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
    // Widths first: the natural heights depend on them.
    const right = cols.right;
    const left = cols.left;
    for (const [s, column] of [
      [row1, left],
      [toggle, right],
      [status, right],
      [notice, left],
      [card, left],
      [debug, left],
    ] as const) {
      this.write(s, { width: `${column.width}px` });
    }
    // The natural heights count what the last layout's heights scroll or cut off (naturalHeight), so
    // that measuring needs no style change.
    this.observe([row1, toggle, status, notice, card, debug, panel]);

    const flexible = (s: HTMLElement): Flexible | null => {
      const c = shown(s);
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

    // The notice inside its live region, while one shows.
    const noticeContent = content(content(notice));
    const layout = computeLayout({
      w,
      h,
      insets,
      row1: row1.getBoundingClientRect().height,
      toggle: content(toggle)?.getBoundingClientRect().height ?? 0,
      notice: noticeContent === null ? null : noticeContent.getBoundingClientRect().height,
      status: flexible(status),
      card: flexible(card),
      debug: flexible(debug),
      panel: { natural: panelNatural, min: panelMin },
    });
    this.layout = layout;

    this.place(row1, layout.row1);
    this.place(toggle, layout.toggle);
    this.place(notice, layout.notice);
    this.place(status, layout.status);
    this.place(card, layout.card);
    this.place(debug, layout.debug);
    const top = content(card);
    if (top?.dataset.testid === 'first-run-hint') this.onHintRoom?.(layout.card?.shown ?? true);

    const p = layout.panel;
    this.write(panel, {
      left: `${p.x}px`,
      width: `${p.width}px`,
      bottom: `${p.bottom}px`,
      maxHeight: `${p.maxHeight}px`,
    });
    if (sunPanel !== null && pinned instanceof HTMLElement) {
      // G5: the room below the pinned row, as the panel's own frame leaves it.
      const frame = sunPanel.getBoundingClientRect().height - sunPanel.clientHeight + paddingOf(sunPanel);
      const unpin = p.maxHeight - frame - pinned.getBoundingClientRect().height < PANEL_UNPIN_BELOW;
      if (unpin !== (sunPanel.dataset.unpinned !== undefined)) {
        if (unpin) sunPanel.dataset.unpinned = '';
        else delete sunPanel.dataset.unpinned;
      }
    }
    const buttons = panel.querySelector<HTMLElement>(':scope > .buttons-row');
    const transient = panel.querySelector<HTMLElement>(':scope > .transient-notices');
    if (cols.kind === 'wide') {
      // The buttons at the bottom right of the safe area (UI-17), the notices centred in it (UI-22).
      const gap = w - insets.right - GAP - (p.x + p.width);
      if (buttons !== null) this.write(buttons, { right: `${-gap}px`, left: '' });
      if (transient !== null)
        this.write(transient, { left: '0px', width: `${w - insets.left - insets.right - 2 * GAP}px` });
    } else {
      if (buttons !== null) this.write(buttons, { right: '', left: '' });
      if (transient !== null) this.write(transient, { left: '', width: '' });
    }
    // WEB-11, UI-38: the focused map's ring runs around the part of the map that the docked panel
    // leaves visible (map.css), so that it shows on all four sides.
    const covered = mapCoveredBottom(cols.kind, box.bottom, sunPanel?.getBoundingClientRect().top ?? box.bottom);
    const value = `${covered}px`;
    if (screen.style.getPropertyValue('--map-covered-bottom') !== value) {
      screen.style.setProperty('--map-covered-bottom', value);
    }
  }

  private place(s: HTMLElement, place: Place | null): void {
    // A slot the layout gives no place (nothing shown in it, or idle content) rests at the corner.
    if (place === null) {
      this.write(s, { left: '0px', top: '0px' });
      this.hide(s, false);
      return;
    }
    this.write(s, { left: `${place.x}px`, top: `${place.y}px`, width: `${place.width}px` });
    const c = shown(s);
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
  private write(
    el: HTMLElement,
    styles: Partial<Record<'left' | 'top' | 'width' | 'bottom' | 'right' | 'maxHeight', string>>,
  ) {
    const style = el.style;
    for (const [name, value] of Object.entries(styles) as [keyof typeof styles, string][]) {
      if (style[name] !== value) style[name] = value;
    }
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
