// The map screen: the map and the elements that float over it (VIEW-1, VIEW-10, VIEW-11; D4.11).
//
// Each floating element stands in a slot of its own, which this component places by `layout()`: it
// measures the size that each element wants at the width that the layout offers it, then sets each
// slot's box. It knows the elements of other packages (the overlay toggle, the status card, the debug
// box, the location button and notice, the panel) only by their test ids and sizes. A card that the
// layout lets scroll gets its slot's height as its largest and scrolls its content; the debug box is cut
// to its slot (its lines give way first, and it cannot be scrolled, CFG-4); an element that gave way
// stays mounted in a hidden slot, so that it keeps its state (VIEW-11). The layout runs again after
// every render, when the window, the safe area or the crosshair changes, when an element's content
// changes, and when the fonts have loaded.
//
// What this component decides besides the places: the top card is the first-run hint until `Got it`,
// except while `Sun & shade` is selected (VIEW-12), else the attribution card while it is expanded
// (VIEW-13); an attribution card that its button opened stands in the hint's place. The attribution
// button is always shown; a tap closes the card where it is shown and opens it where it is not (collapsed,
// hidden for lack of room, or behind the hint), and a card that it opened is kept while room runs short
// (VIEW-11). The status card shows while `Sun & shade` is selected and the overlay has a notice (OVL-5).
// The offline notice shows while the browser reports no network, the slowed notice while online and the
// scheduler says so (STATE-2); the debug box while a debug switch is on (CFG-4). A gesture or tap on the
// map collapses the attribution card that the launch expanded (VIEW-13).

import './chrome.css';
import { useSignal } from '@preact/signals';
import type { ComponentChildren, JSX } from 'preact';
import { useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { useApp } from '../look/context.ts';
import { MapView } from '../map/MapView.tsx';
import { SunPanel } from '../panel/SunPanel.tsx';
import { Attribution, AttributionButton } from './Attribution.tsx';
import { createAttributionCard } from './attribution-card.ts';
import { DebugBox } from './DebugBox.tsx';
import { FirstRunHint } from './FirstRunHint.tsx';
import { LocationButton } from './LocationButton.tsx';
import { LocationNotice } from './LocationNotice.tsx';
import { type Box, IDS, type LayoutResult, layout } from './layout.ts';
import { OfflineNotice } from './OfflineNotice.tsx';
import { OverlayToggle } from './OverlayToggle.tsx';
import { SearchPill } from './SearchPill.tsx';
import { SettingsButton } from './SettingsButton.tsx';
import { SlowedNotice } from './SlowedNotice.tsx';
import { StatusCard } from './StatusCard.tsx';

/** The elements that the layout places at the bottom: their slots are anchored to their bottom edge, so
 *  that the docked panel stays on the window's edge while its content changes. */
const BOTTOM = new Set<string>([IDS.panel, IDS.location, IDS.attributionButton, IDS.locationNotice]);

/** Keys of the focused map that move it (SITE-4): a gesture of the keyboard (VIEW-13). */
const MAP_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '-', '=']);

/** Whether an event happened on the map itself, not on a floating element. */
function onMap(event: Event): boolean {
  const target = event.target;
  return target instanceof Element && target.closest('[data-testid="map"]') !== null;
}

/** The slot of one floating element. */
function Slot(props: { id: string; children?: ComponentChildren }): JSX.Element {
  return (
    <div class="chrome-slot" data-slot={props.id}>
      {props.children}
    </div>
  );
}

/** The size the element in a slot wants at a width, without the limits of an earlier layout. */
function measure(slot: HTMLElement, offered: number): { w: number; h: number } | null {
  const element = slot.firstElementChild as HTMLElement | null;
  if (element === null) return null;
  slot.hidden = false;
  slot.removeAttribute('data-fit');
  const style = slot.style;
  style.left = '0px';
  style.top = '0px';
  style.bottom = 'auto';
  style.width = `${Math.max(0, offered)}px`;
  style.height = '';
  const r = element.getBoundingClientRect();
  // The height is the slot's, which holds the margins of the element's content that collapse through it.
  const h = slot.getBoundingClientRect().height;
  // Content that runs past the element's own box (its own limits, or a text that cannot wrap) counts too.
  const extraW = element.clientWidth > 0 ? Math.max(0, element.scrollWidth - element.clientWidth) : 0;
  const extraH = element.clientHeight > 0 ? Math.max(0, element.scrollHeight - element.clientHeight) : 0;
  if (extraW > 0.5) {
    // Content that cannot wrap within the width offered: the width it needs is its smallest whole width.
    style.width = 'min-content';
    const least = slot.getBoundingClientRect().width;
    style.width = `${Math.max(0, offered)}px`;
    return { w: Math.max(least, r.width), h: Math.max(h, r.height) + extraH };
  }
  return { w: r.width, h: Math.max(h, r.height) + extraH };
}

/** Writes a style only when it changes, so that nothing is laid out again for nothing. */
function set(style: CSSStyleDeclaration, name: 'left' | 'top' | 'bottom' | 'width' | 'height', value: string): void {
  if (style[name] !== value) style[name] = value;
}

const px = (v: number): string => `${Math.round(v * 100) / 100}px`;

export function MapScreen(): JSX.Element {
  const { connectivity, location, overlay, platform, scheduler, settings } = useApp();
  // The attribution card's state lives from the launch (the page load) on (STATE-3).
  const card = useMemo(() => createAttributionCard(platform.clock), []);
  /** `Got it` was tapped in this page: the hint stays away also where storage is refused (STATE-4). */
  const dismissedHere = useSignal(false);
  /** The layout hid the attribution card for lack of room (VIEW-13: a tap of its button opens it). */
  const roomless = useSignal(false);
  const root = useRef<HTMLElement>(null);
  const relayoutRef = useRef<() => void>(() => {});

  const on = overlay.on.value;
  const online = connectivity.online.value;
  const s = settings.values.value;
  const notice = overlay.notice.value;
  const dismissed = settings.kept.value.hintDismissed || dismissedHere.value;
  const expanded = card.expanded.value;
  const byButton = card.byButton.value;
  const debug = s.debugTimings || s.debugTiles || s.debugDayState || s.debugAgreement;
  /** VIEW-12: the hint's time; the card that the button opened stands in its place (VIEW-13). */
  const hintTime = !dismissed && !on;
  const attributionShown = expanded && (byButton || !hintTime);
  const hint = hintTime && !attributionShown;
  /** The card that its button opened is kept while room runs short (VIEW-11, VIEW-13). */
  const kept = attributionShown && byButton ? [IDS.attribution] : [];
  /** Whether the card is on the screen now: expanded, and not hidden for lack of room. */
  const cardOnScreen = attributionShown && !roomless.value;

  const gotIt = (): void => {
    dismissedHere.value = true;
    settings.keep('hintDismissed', true);
    card.dismiss();
  };

  // A gesture or tap on the map collapses the card (VIEW-13); taps elsewhere do not.
  const touched = (event: Event): void => {
    if (card.expanded.peek() && onMap(event)) card.collapse();
  };
  const keyed = (event: KeyboardEvent): void => {
    if (MAP_KEYS.has(event.key)) touched(event);
  };

  relayoutRef.current = (): void => {
    const main = root.current;
    if (main === null) return;
    const frame = main.getBoundingClientRect();
    const win = { w: main.clientWidth, h: main.clientHeight };
    const probe = main.querySelector<HTMLElement>('.chrome-safe')?.getBoundingClientRect();
    const insets = probe
      ? {
          top: Math.max(0, probe.top - frame.top),
          left: Math.max(0, probe.left - frame.left),
          right: Math.max(0, frame.left + win.w - probe.right),
          bottom: Math.max(0, frame.top + win.h - probe.bottom),
        }
      : { top: 0, right: 0, bottom: 0, left: 0 };
    const mark = main.querySelector('[data-testid="crosshair"]')?.getBoundingClientRect();
    const crosshair: Box | undefined =
      mark && mark.width > 0 && mark.height > 0
        ? { x: mark.left - frame.left, y: mark.top - frame.top, w: mark.width, h: mark.height }
        : undefined;
    const slots = new Map<string, HTMLElement>();
    for (const slot of main.querySelectorAll<HTMLElement>('.chrome-slot')) {
      slots.set(slot.dataset.slot ?? '', slot);
    }
    const sizes = new Map<string, { w: number; h: number } | null>();
    const wanted = (id: string, offered: number): { w: number; h: number } | null => {
      const key = `${id} ${Math.round(offered * 100)}`;
      if (!sizes.has(key)) {
        const slot = slots.get(id);
        sizes.set(key, slot === undefined ? null : measure(slot, offered));
      }
      return sizes.get(key) ?? null;
    };
    const result = layout({ window: win, insets, wanted, crosshair, kept: kept });
    apply(main, slots, result, win, insets);
    if (roomless.peek() !== result.hidden.includes(IDS.attribution)) {
      roomless.value = result.hidden.includes(IDS.attribution);
    }
  };

  // After every render: the elements shown may have changed.
  useLayoutEffect(() => relayoutRef.current());

  // The window, the safe area, the crosshair, an element's content and the fonts.
  useLayoutEffect(() => {
    const main = root.current;
    if (main === null) return;
    const relayout = (): void => relayoutRef.current();
    const watched = new Set<Element>();
    const structural = new Set<Element>();
    const resized = new ResizeObserver((entries) => {
      // The window, the safe area and the crosshair at once; an element's own size in the next frame,
      // after the layout that this one has started (no loop of resize notifications).
      if (entries.some((e) => structural.has(e.target))) relayout();
      else platform.frames.request(relayout);
      watch();
    });
    const watch = (): void => {
      const now = new Set<Element>([main]);
      const probe = main.querySelector('.chrome-safe');
      if (probe) now.add(probe);
      const mark = main.querySelector('[data-testid="crosshair"]');
      if (mark) now.add(mark);
      structural.clear();
      for (const e of now) structural.add(e);
      for (const slot of main.querySelectorAll('.chrome-slot'))
        if (slot.firstElementChild) now.add(slot.firstElementChild);
      for (const e of watched) {
        if (!now.has(e)) {
          resized.unobserve(e);
          watched.delete(e);
        }
      }
      for (const e of now) {
        if (!watched.has(e)) {
          resized.observe(e);
          watched.add(e);
        }
      }
    };
    watch();
    const changed = new MutationObserver(() => {
      relayout();
      watch();
    });
    changed.observe(main, { childList: true, subtree: true, characterData: true });
    const fonts = document.fonts;
    fonts?.addEventListener('loadingdone', relayout);
    return () => {
      resized.disconnect();
      changed.disconnect();
      fonts?.removeEventListener('loadingdone', relayout);
      card.dispose();
    };
  }, []);

  return (
    <main
      data-testid="map-screen"
      class="map-screen"
      ref={root}
      onPointerDownCapture={touched}
      onWheelCapture={touched}
      onKeyDownCapture={keyed}
    >
      <MapView />
      <div class="chrome-safe" aria-hidden="true" />
      <div class="chrome">
        <div class="chrome-dock-fill" hidden aria-hidden="true" />
        <Slot id={IDS.pill}>
          <SearchPill />
        </Slot>
        <Slot id={IDS.settings}>
          <SettingsButton />
        </Slot>
        <Slot id={IDS.toggle}>
          <OverlayToggle />
        </Slot>
        <Slot id={IDS.status}>{on && notice !== null && <StatusCard notice={notice} />}</Slot>
        <Slot id={IDS.offline}>{!online && <OfflineNotice />}</Slot>
        <Slot id={IDS.slowed}>{online && scheduler.slowed.value && <SlowedNotice />}</Slot>
        <Slot id={IDS.hint}>{hint && <FirstRunHint onGotIt={gotIt} />}</Slot>
        <Slot id={IDS.attribution}>{attributionShown && <Attribution />}</Slot>
        <Slot id={IDS.debug}>{debug && <DebugBox />}</Slot>
        <Slot id={IDS.locationNotice}>{location.notice.value !== null && <LocationNotice />}</Slot>
        <Slot id={IDS.attributionButton}>
          <AttributionButton open={cardOnScreen} onToggle={() => card.toggle(attributionShown && !roomless.peek())} />
        </Slot>
        <Slot id={IDS.location}>
          <LocationButton />
        </Slot>
        <Slot id={IDS.panel}>
          <SunPanel />
        </Slot>
      </div>
    </main>
  );
}

/** Sets each slot's box, how its element fits, and the strip of Paper below the docked panel. */
function apply(
  main: HTMLElement,
  slots: ReadonlyMap<string, HTMLElement>,
  result: LayoutResult,
  win: { w: number; h: number },
  insets: { top: number; right: number; bottom: number; left: number },
): void {
  for (const [id, slot] of slots) {
    const box = result.boxes[id];
    const style = slot.style;
    if (box === undefined) {
      if (!slot.hidden) slot.hidden = true;
      continue;
    }
    if (slot.hidden) slot.hidden = false;
    const fit = result.scrolling.includes(id) ? 'scroll' : result.clipped?.includes(id) ? 'clip' : null;
    if (fit === null) slot.removeAttribute('data-fit');
    else if (slot.dataset.fit !== fit) slot.dataset.fit = fit;
    if (result.docked === id) slot.dataset.docked = '';
    else slot.removeAttribute('data-docked');
    set(style, 'left', px(box.x));
    set(style, 'width', px(box.w));
    // A slot whose element fits takes the element's own height; one whose element scrolls or is cut has
    // the height of its box, which is the element's largest.
    set(style, 'height', fit === null ? '' : px(box.h));
    if (BOTTOM.has(id)) {
      set(style, 'top', 'auto');
      set(style, 'bottom', px(win.h - box.y - box.h));
    } else {
      set(style, 'bottom', 'auto');
      set(style, 'top', px(box.y));
    }
  }
  // Below the docked panel, the system's inset at the bottom is Paper too: the panel reaches the edge.
  const fill = main.querySelector<HTMLElement>('.chrome-dock-fill');
  const panel = result.docked ? result.boxes[result.docked] : undefined;
  if (fill !== null) {
    const show = panel !== undefined && insets.bottom > 0;
    if (fill.hidden === show) fill.hidden = !show;
    if (show && panel) {
      set(fill.style, 'left', px(panel.x));
      set(fill.style, 'width', px(panel.w));
      set(fill.style, 'top', px(win.h - insets.bottom));
      set(fill.style, 'height', px(insets.bottom));
    }
  }
}
