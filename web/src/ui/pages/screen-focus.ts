/**
 * The keyboard focus when a page opens or closes (WEB-11, UI-38, UI-2; architecture §11 D61). The
 * screen that gives way is hidden, and the browser would drop the focus on the page's body:
 *
 * - a page that opens takes the focus on its title, so that a screen reader names the page and the
 *   next Tab goes on into it; the Search page focuses its field itself (SRCH-4);
 * - a screen shown again gives the focus back to the element of it that last had it (the Settings
 *   button, the search pill, the `Custom` entry), without scrolling; else a page's title.
 */
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';

/** The screens' roots: the map screen and the pages (ui/shell/MapScreen.tsx, ./PageFrame.tsx). */
const SCREEN = '.map-screen, .page';

function screenOf(el: Element | null): Element | null {
  return el?.closest(SCREEN) ?? null;
}

function focusable(el: Element | undefined, screen: Element): el is HTMLElement {
  return (
    el instanceof HTMLElement &&
    el.isConnected &&
    screen.contains(el) &&
    el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
  );
}

function focusTitle(screen: Element): void {
  screen.querySelector<HTMLElement>(':scope > .top-bar .page-title')?.focus({ preventScroll: true });
}

/** `depth`: the number of open pages; `top()`: the root of the screen shown now. */
export function useScreenFocus(depth: number, top: () => Element | null): void {
  const lastFocused = useRef(new WeakMap<Element, Element>());
  const shownDepth = useRef(depth);

  useEffect(() => {
    const remember = (event: FocusEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const screen = screenOf(target);
      if (screen !== null && target !== null) lastFocused.current.set(screen, target);
    };
    document.addEventListener('focusin', remember);
    return () => document.removeEventListener('focusin', remember);
  }, []);

  useLayoutEffect(() => {
    const before = shownDepth.current;
    shownDepth.current = depth;
    if (depth === before) return;
    const screen = top();
    if (screen === null) return;
    if (depth > before) {
      focusTitle(screen);
      return;
    }
    const last = lastFocused.current.get(screen);
    if (focusable(last, screen)) last.focus({ preventScroll: true });
    else focusTitle(screen);
  }, [depth]);
}
