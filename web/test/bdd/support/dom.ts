/**
 * What the definitions read in the page's DOM (STEPS.md 3.4, 6.10, 6.11): elements by test id or
 * visible text, visible text and lines, bounds, visibility, the current screen, scrolling.
 *
 * `pageHelpers` runs in the page: the definitions install it as `window.__sunshineBddHelpers` by an
 * init script (`installHelpersScript`), which runs before the page's own scripts, outside its
 * content security policy, and adds no listener and no timer. It is self-contained: it uses nothing
 * from outside its body, as its source is sent to the page.
 */

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function pageHelpers() {
  /** The screens of UI-49: the map screen and the pages. */
  const SCREENS = ['map-screen', 'settings-page', 'custom-resolution-page', 'search-page', 'offline-page'];
  const CONTROL_SELECTOR =
    'button, a[href], input, select, textarea, summary, [role="button"], [role="link"], [role="switch"], ' +
    '[role="slider"], [role="checkbox"], [role="radio"], [role="tab"], [role="textbox"], [role="searchbox"], ' +
    '[role="option"], [role="combobox"], [role="spinbutton"], [role="menuitem"]';

  const byTestId = (id: string, root: ParentNode = document): Element[] => [
    ...root.querySelectorAll(`[data-testid="${CSS.escape(id)}"]`),
  ];

  /** Rendered and not hidden: not display none, not visibility hidden, not fully transparent, and
   *  with a box. It may lie scrolled out of view (STEPS.md step 100). */
  const rendered = (el: Element): boolean => {
    if (!el.isConnected) return false;
    if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 || r.height > 0;
  };

  /** The screen root that contains the element, if any. */
  const screenOf = (el: Element): Element | null => {
    for (let e: Element | null = el; e; e = e.parentElement) {
      const id = e.getAttribute('data-testid');
      if (id && SCREENS.includes(id)) return e;
    }
    return null;
  };

  /** The current screen: the page shown on top, else the map screen. A page is on top when it is
   *  rendered and holds the point at the middle of the window. */
  const currentScreen = (): Element | null => {
    const shown = SCREENS.flatMap((id) => byTestId(id)).filter(rendered);
    const pages = shown.filter((e) => e.getAttribute('data-testid') !== 'map-screen');
    const middle = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    const top = middle ? screenOf(middle) : null;
    if (top && pages.includes(top)) return top;
    if (pages.length > 0) return pages[pages.length - 1]!;
    return shown[0] ?? null;
  };

  /** On the current screen: not inside another screen's root (STEPS.md step 100). Elements outside
   *  every screen root (dialogs, notices at the page's top level) belong to the current screen. */
  const onCurrentScreen = (el: Element): boolean => {
    const s = screenOf(el);
    return s === null || s === currentScreen();
  };

  const shown = (el: Element): boolean => rendered(el) && onCurrentScreen(el);

  const isField = (el: Element): el is HTMLInputElement | HTMLTextAreaElement =>
    el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLInputElement && !['checkbox', 'radio', 'range', 'button', 'submit', 'hidden'].includes(el.type));

  /** STEPS.md 3.4: the visible text, its blocks trimmed and joined by one space, white space runs
   *  made one space; a text field's text is its value, or its placeholder while it is empty. */
  const visibleText = (el: Element): string => {
    const parts: string[] = [];
    const walk = (e: Element): void => {
      if (!rendered(e) && e !== el) return;
      if (isField(e)) {
        parts.push(e.value !== '' ? e.value : e.placeholder);
        return;
      }
      if (e instanceof HTMLSelectElement) {
        parts.push(e.selectedOptions[0]?.text ?? '');
        return;
      }
      if (!e.querySelector('input, textarea, select')) {
        parts.push(e instanceof HTMLElement ? e.innerText : (e.textContent ?? ''));
        return;
      }
      for (const n of e.childNodes) {
        if (n instanceof Element) walk(n);
        else if (n.nodeType === Node.TEXT_NODE) parts.push(n.textContent ?? '');
      }
    };
    walk(el);
    return parts
      .map((p) => p.replace(/\s+/g, ' ').trim())
      .filter((p) => p !== '')
      .join(' ');
  };

  /** Step 104: the separate lines of text, in order. */
  const lines = (el: Element): string[] => {
    const text = el instanceof HTMLElement ? el.innerText : (el.textContent ?? '');
    return text
      .split('\n')
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter((l) => l !== '');
  };

  /** Step 105: the rows into which the element's text breaks as drawn, white space at the breaks
   *  left out. Characters are grouped into rows by their boxes' vertical middles. */
  const wrappedLines = (el: Element): string[] => {
    const rows: { top: number; bottom: number; text: string }[] = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = n.textContent ?? '';
      for (let i = 0; i < t.length; i += 1) {
        range.setStart(n, i);
        range.setEnd(n, i + 1);
        const r = range.getClientRects()[0];
        if (!r || (r.width === 0 && r.height === 0)) continue;
        const mid = (r.top + r.bottom) / 2;
        const row = rows.find((x) => mid >= x.top && mid <= x.bottom);
        if (row) row.text += t[i];
        else rows.push({ top: r.top, bottom: r.bottom, text: t[i]! });
      }
    }
    return rows
      .sort((a, b) => a.top - b.top)
      .map((r) => r.text.replace(/\s+/g, ' ').trim())
      .filter((s) => s !== '');
  };

  const box = (e: Element): Box => {
    const r = e.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  };
  /**
   * The element that a bounds marker (BOUNDS_MARKER of the contract) names for `el`: `el` itself
   * when it carries the marker; else the first marked descendant that belongs to `el`, that is,
   * with no other test-id element between it and `el` (a marker inside another test-id element
   * measures that element); else `el`. A wrapper's marker thus never takes the bounds of a
   * control that has a test id of its own.
   */
  const marked = (el: Element, attr: string): Element => {
    if (el.hasAttribute(attr)) return el;
    for (const d of el.querySelectorAll(`[${attr}]`)) {
      if (d.closest('[data-testid]') === el) return d;
    }
    return el;
  };

  /** Visible bounds (6.11, BOUNDS_MARKER of the contract). */
  const visibleBounds = (el: Element): Box => box(marked(el, 'data-visible-bounds'));
  /** Touch box (UI-45, BOUNDS_MARKER of the contract). */
  const touchBox = (el: Element): Box => box(marked(el, 'data-touch-target'));

  /** The element that the user operates: the element, or where it is a wrapper, the one control
   *  inside it (STEPS.md step 224). */
  const operated = (el: Element): Element => {
    if (el.matches(CONTROL_SELECTOR) || el.hasAttribute('tabindex')) return el;
    const inner = [...el.querySelectorAll(CONTROL_SELECTOR)].filter(rendered);
    return inner.length === 1 ? inner[0]! : el;
  };

  /**
   * The element of a target (STEPS.md 3.2 `{target}`): by test id, the element that carries it
   * (unique, shown on the current screen); by visible text, the innermost shown element whose
   * whole visible text it is, which must be unique. Throws a message when there is none or more.
   */
  const find = (kind: 'id' | 'text', value: string, within: Element | null): Element => {
    const root: ParentNode = within ?? document;
    if (kind === 'id') {
      const all = byTestId(value, root);
      const visible = all.filter(shown);
      if (visible.length === 1) return visible[0]!;
      if (visible.length > 1) throw new Error(`${visible.length} shown elements carry the test id ${value}`);
      if (all.length === 1) return all[0]!; // there but not shown: checks of "not shown" read it
      if (all.length > 1) throw new Error(`${all.length} elements carry the test id ${value}, none shown`);
      throw new Error(`no element carries the test id ${value}`);
    }
    const candidates = [...root.querySelectorAll('*')].filter((e) => shown(e) && visibleText(e) === value);
    const innermost = candidates.filter((e) => !candidates.some((o) => o !== e && e.contains(o)));
    if (innermost.length === 1) return innermost[0]!;
    if (innermost.length === 0) throw new Error(`no shown element has the visible text "${value}"`);
    throw new Error(`${innermost.length} shown elements have the visible text "${value}"; it must be unique`);
  };

  const scrollsY = (e: Element): boolean => /(auto|scroll|overlay)/.test(getComputedStyle(e).overflowY);

  /**
   * The scrolling element of a target (steps 98, 99, 134): the element itself when its overflow
   * scrolls vertically; else the one outermost such element inside it; else the nearest such
   * ancestor, or the document's scrolling element.
   */
  const scroller = (el: Element): Element | null => {
    if (scrollsY(el)) return el;
    const inner = [...el.querySelectorAll('*')].filter((e) => scrollsY(e) && rendered(e));
    const outermost = inner.filter((e) => !inner.some((o) => o !== e && o.contains(e)));
    if (outermost.length === 1) return outermost[0]!;
    if (outermost.length > 1)
      throw new Error(`${outermost.length} scrolling elements lie inside; the step cannot tell which scrolls`);
    for (let e = el.parentElement; e; e = e.parentElement) if (scrollsY(e)) return e;
    return document.scrollingElement;
  };

  /** Steps 133, 250: the elements of the target, itself included, whose content is taller than
   *  their visible part (±0.5 pt), and whether the user can scroll them (overflow auto, scroll or
   *  overlay) or they clip it. Form fields aside. */
  const overflowing = (el: Element): { scrollable: string[]; clipped: string[] } => {
    const out = { scrollable: [] as string[], clipped: [] as string[] };
    for (const e of [el, ...el.querySelectorAll('*')]) {
      if (
        !rendered(e) ||
        e instanceof HTMLInputElement ||
        e instanceof HTMLTextAreaElement ||
        e instanceof HTMLSelectElement
      )
        continue;
      if (e.scrollHeight <= e.clientHeight + 0.5 || e.clientHeight === 0) continue;
      const oy = getComputedStyle(e).overflowY;
      if (/(auto|scroll|overlay)/.test(oy)) out.scrollable.push(describeElement(e));
      else if (oy !== 'visible') out.clipped.push(describeElement(e));
    }
    return out;
  };

  /** A point at which a tap reaches the element (it or a descendant is hit there), or null.
   *  Tries the centre of the element's visible part first, then a grid over it. For a link inside a
   *  line, the points of its text first (STEPS.md step 79). */
  const tapPoint = (el: Element): { x: number; y: number } | null => {
    const hits = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
      const h = document.elementFromPoint(x, y);
      return !!h && (h === el || el.contains(h));
    };
    const rects: DOMRect[] = [];
    if (el instanceof HTMLAnchorElement) {
      const range = document.createRange();
      range.selectNodeContents(el);
      rects.push(...range.getClientRects());
    }
    rects.push(el.getBoundingClientRect());
    for (const r of rects) {
      const left = Math.max(r.left, 0);
      const right = Math.min(r.right, innerWidth);
      const top = Math.max(r.top, 0);
      const bottom = Math.min(r.bottom, innerHeight);
      if (right <= left || bottom <= top) continue;
      const cx = (left + right) / 2;
      const cy = (top + bottom) / 2;
      if (hits(cx, cy)) return { x: cx, y: cy };
      for (let j = 1; j < 8; j += 1) {
        for (let i = 1; i < 8; i += 1) {
          const x = left + ((right - left) * i) / 8;
          const y = top + ((bottom - top) * j) / 8;
          if (hits(x, y)) return { x, y };
        }
      }
    }
    return null;
  };

  /** The parts of the window that an element is clipped to: the window and the padding box of
   *  every ancestor whose overflow clips (a scrolling element's visible part). */
  const clipOf = (el: Element): Box => {
    let left = 0;
    let top = 0;
    let right = innerWidth;
    let bottom = innerHeight;
    for (let a = el.parentElement; a; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      if (a === document.documentElement || a === document.body) continue;
      const r = a.getBoundingClientRect();
      const l = r.left + a.clientLeft;
      const t = r.top + a.clientTop;
      left = Math.max(left, l);
      top = Math.max(top, t);
      right = Math.min(right, l + a.clientWidth);
      bottom = Math.min(bottom, t + a.clientHeight);
    }
    return { x: left, y: top, width: right - left, height: bottom - top };
  };

  /**
   * Step 101: why the element is not fully visible, or null. Shown; its border box inside the
   * window and inside the visible part of every scrolling ancestor (±0.5 pt, DOM-35); and not
   * covered: at every point of a 7 × 7 grid over its box, 1 px in from its edges and inside its
   * rounded corners, hit testing finds the element or one inside it. (Hit testing does not see an element with
   * `pointer-events: none`.)
   */
  const fullyVisibleProblem = (el: Element): string | null => {
    if (!shown(el)) return 'it is not shown';
    const r = el.getBoundingClientRect();
    const c = clipOf(el);
    const eps = 0.5;
    if (r.left < c.x - eps || r.top < c.y - eps || r.right > c.x + c.width + eps || r.bottom > c.y + c.height + eps) {
      return `its box (${r.left}, ${r.top}, ${r.width} × ${r.height}) is not inside the visible part (${c.x}, ${c.y}, ${c.width} × ${c.height})`;
    }
    // Rounded corners: points outside the element's rounded border box are not its own.
    const radii = cornerRadii(el);
    const inShape = (x: number, y: number): boolean => {
      const corners: [number, number, number][] = [
        [r.left + radii[0], r.top + radii[0], radii[0]],
        [r.right - radii[1], r.top + radii[1], radii[1]],
        [r.right - radii[2], r.bottom - radii[2], radii[2]],
        [r.left + radii[3], r.bottom - radii[3], radii[3]],
      ];
      const [tl, tr, br, bl] = corners as [
        [number, number, number],
        [number, number, number],
        [number, number, number],
        [number, number, number],
      ];
      if (x < tl[0] && y < tl[1]) return Math.hypot(x - tl[0], y - tl[1]) <= tl[2] - 1;
      if (x > tr[0] && y < tr[1]) return Math.hypot(x - tr[0], y - tr[1]) <= tr[2] - 1;
      if (x > br[0] && y > br[1]) return Math.hypot(x - br[0], y - br[1]) <= br[2] - 1;
      if (x < bl[0] && y > bl[1]) return Math.hypot(x - bl[0], y - bl[1]) <= bl[2] - 1;
      return true;
    };
    for (let j = 0; j < 7; j += 1) {
      for (let i = 0; i < 7; i += 1) {
        const x = r.left + 1 + ((r.width - 2) * i) / 6;
        const y = r.top + 1 + ((r.height - 2) * j) / 6;
        if (!inShape(x, y)) continue;
        const h = document.elementFromPoint(x, y);
        if (h && h !== el && !el.contains(h)) {
          const id = h.closest('[data-testid]')?.getAttribute('data-testid');
          return `at (${x.toFixed(1)}, ${y.toFixed(1)}) it is covered by <${h.tagName.toLowerCase()}>${id ? ` in #${id}` : ''}`;
        }
      }
    }
    return null;
  };

  /**
   * Step 223: how many visible characters of the element are drawn with an underline and how
   * many without. A character is underlined when its parent or an ancestor whose decoration
   * propagates to it (CSS Text Decoration 3: not across an atomic inline, a float or an absolutely
   * positioned box) has a `text-decoration-line` with `underline` in a colour that is not
   * transparent and a thickness that is not 0.
   */
  const underlineCounts = (el: Element): { underlined: number; plain: number } => {
    const decorated = (start: Element): boolean => {
      for (let a: Element | null = start; a; a = a.parentElement) {
        const s = getComputedStyle(a);
        if (s.textDecorationLine.includes('underline')) {
          const transparent =
            /rgba\([^)]*,\s*0\)$/.test(s.textDecorationColor) || s.textDecorationColor === 'transparent';
          const thin =
            s.textDecorationThickness !== 'auto' &&
            s.textDecorationThickness !== 'from-font' &&
            parseFloat(s.textDecorationThickness) === 0;
          if (!transparent && !thin) return true;
        }
        const atomic = /^inline-(block|flex|grid|table)$/.test(s.display);
        if (atomic || s.cssFloat !== 'none' || s.position === 'absolute' || s.position === 'fixed') return false;
      }
      return false;
    };
    let underlined = 0;
    let plain = 0;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const parent = n.parentElement;
      if (!parent || !rendered(parent)) continue;
      const chars = (n.textContent ?? '').replace(/\s+/g, '').length;
      if (chars === 0) continue;
      if (decorated(parent)) underlined += chars;
      else plain += chars;
    }
    return { underlined, plain };
  };

  /** The open dialogs of the app (steps 82, 114–118): rendered `dialog[open]` and elements with the
   *  role dialog or alertdialog. */
  const openDialogs = (): Element[] =>
    [...document.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"]')].filter(rendered);

  /**
   * Step 120: the elements of the current screen that are announced as a button, link, switch,
   * slider or text field, or that take the keyboard focus (`tabindex` ≥ 0), and that are neither
   * one of `targets` nor inside one. Elements that only react to a tap through an event listener
   * are found by the definition through the browser's debugger (CDP), from `candidates`.
   */
  const strayControls = (targets: Element[]): { controls: string[]; candidates: Element[] } => {
    const inside = (e: Element): boolean => targets.some((t) => t === e || t.contains(e));
    const describe = (e: Element): string => {
      const id = e.getAttribute('data-testid');
      const near = e.closest('[data-testid]')?.getAttribute('data-testid');
      return `<${e.tagName.toLowerCase()}>${id ? ` #${id}` : near ? ` in #${near}` : ''} "${visibleText(e).slice(0, 40)}"`;
    };
    const all = [...document.body.querySelectorAll('*')].filter((e) => shown(e) && !inside(e));
    const controls = all.filter((e) => {
      if (e.matches(CONTROL_SELECTOR)) return !(e instanceof HTMLInputElement && e.type === 'hidden');
      const ti = e.getAttribute('tabindex');
      return ti !== null && Number(ti) >= 0;
    });
    return { controls: controls.map(describe), candidates: all };
  };

  const describeElement = (e: Element): string => {
    const id = e.getAttribute('data-testid');
    const near = e.closest('[data-testid]')?.getAttribute('data-testid');
    return `<${e.tagName.toLowerCase()}>${id ? ` #${id}` : near ? ` in #${near}` : ''}`;
  };

  /** What an element paints beyond its visible bounds: its box shadows (offset, blur, spread)
   *  and drop-shadow filters widen the box it covers (6.12: pixels under a floating element). */
  const paintBox = (el: Element): Box => {
    const target = marked(el, 'data-visible-bounds');
    const b = box(target);
    let [l, t, r, btm] = [0, 0, 0, 0];
    for (const e of new Set([target, el])) {
      const s = getComputedStyle(e);
      const shadows = `${s.boxShadow === 'none' ? '' : s.boxShadow},${s.filter.includes('drop-shadow') ? s.filter : ''}`;
      // Lengths of each shadow: x, y, blur and spread (spread absent for drop-shadow).
      for (const part of shadows.split(/,(?![^(]*\))/)) {
        if (part.includes('inset')) continue;
        const nums = [...part.replace(/rgba?\([^)]*\)|#[0-9a-f]+/gi, '').matchAll(/(-?\d*\.?\d+)px/g)].map((m) =>
          Number(m[1]),
        );
        if (nums.length < 2) continue;
        const [x, y, blur = 0, spread = 0] = nums as [number, number, number?, number?];
        const reach = blur + spread;
        l = Math.max(l, reach - x);
        r = Math.max(r, reach + x);
        t = Math.max(t, reach - y);
        btm = Math.max(btm, reach + y);
      }
    }
    return { x: b.x - l, y: b.y - t, width: b.width + l + r, height: b.height + t + btm };
  };

  /** The floating elements of 6.11 that are shown. */
  const FLOATING = [
    'coordinates-label',
    'settings-button',
    'location-button',
    'attribution-button',
    'overlay-toggle',
    'overlay-status-card',
    'attribution',
    'first-run-hint',
    'debug-box',
    'sun-panel',
    'offline-notice',
    'slowed-notice',
  ];
  const floating = (): { id: string; el: Element }[] =>
    FLOATING.flatMap((id) =>
      byTestId(id)
        .filter(shown)
        .map((el) => ({ id, el })),
    );

  /**
   * What an element paints with SVG strokes, as segments in page points with the half width of
   * each stroke (including a Paper edge drawn as a wider stroke under the Ink one): every path, line
   * or polyline below it is sampled along its length and mapped by its
   * screen transform. Empty where the element draws no stroke (then the caller takes its box).
   */
  const strokesOf = (el: Element): { x1: number; y1: number; x2: number; y2: number; half: number }[] => {
    const out: { x1: number; y1: number; x2: number; y2: number; half: number }[] = [];
    const shapes = el.matches('path, line, polyline') ? [el] : [...el.querySelectorAll('path, line, polyline')];
    for (const g of shapes) {
      if (!(g instanceof SVGGeometryElement)) continue;
      const style = getComputedStyle(g);
      const width = parseFloat(style.strokeWidth);
      if (style.stroke === 'none' || !(width > 0)) continue;
      const m = g.getScreenCTM();
      if (!m) continue;
      // The stroke's width is in user units: scale it by the transform's linear part.
      const scale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
      // getPointAtLength runs on across a path's move commands, so a jump between two samples
      // (far more than their spacing) is a gap between subpaths, not a stroke. The samples are
      // 0.25 user units apart, so a subpath's ends are caught to within that.
      const total = g.getTotalLength();
      const step = 0.25;
      const n = Math.max(1, Math.ceil(total / step));
      const jump = 4 * step * scale + 1e-6;
      let prev: { x: number; y: number } | null = null;
      for (let i = 0; i <= n; i += 1) {
        const q = g.getPointAtLength((total * i) / n);
        const p = { x: m.a * q.x + m.c * q.y + m.e, y: m.b * q.x + m.d * q.y + m.f };
        if (prev && Math.hypot(p.x - prev.x, p.y - prev.y) <= jump)
          out.push({ x1: prev.x, y1: prev.y, x2: p.x, y2: p.y, half: (width * scale) / 2 });
        prev = p;
      }
    }
    return out;
  };

  /**
   * The geometry of 6.12's counted pixels: the map's box, the marks whose surroundings (2 pt) are
   * left out — the crosshair's drawn strokes (its box where it draws none), the position dot's visible
   * bounds, the accuracy circle as a
   * disc, the sun line as a segment from the crosshair's centre along its exposed azimuth and
   * length with half its thickness — and the boxes that floating elements paint over the map.
   */
  const mapMarks = () => {
    const one = (id: string): Element | null => byTestId(id).filter(shown)[0] ?? null;
    const map = one('map');
    const cross = one('crosshair');
    const dot = one('position-dot');
    const acc = one('position-accuracy');
    const line = one('sun-line');
    let sunLine: { x1: number; y1: number; x2: number; y2: number; half: number } | null = null;
    if (line && cross) {
      const c = box(cross);
      const cx = c.x + c.width / 2;
      const cy = c.y + c.height / 2;
      const az = (Number(line.getAttribute('data-azimuth')) * Math.PI) / 180;
      const len = Number(line.getAttribute('data-length'));
      // The thickness: the stroke of an SVG line, else the thinner side of the element's own box.
      const stroked = line instanceof SVGElement ? line : line.querySelector('line, path, polyline');
      let thick = stroked ? parseFloat(getComputedStyle(stroked).strokeWidth) : NaN;
      if (!Number.isFinite(thick) && line instanceof HTMLElement) thick = Math.min(line.offsetWidth, line.offsetHeight);
      if (!Number.isFinite(thick) || thick <= 0) thick = 4;
      if (Number.isFinite(az) && Number.isFinite(len)) {
        sunLine = { x1: cx, y1: cy, x2: cx + Math.sin(az) * len, y2: cy - Math.cos(az) * len, half: thick / 2 };
      }
    }
    const accBox = acc ? box(acc) : null;
    return {
      map: map ? box(map) : null,
      crosshair: cross ? { box: visibleBounds(cross), strokes: strokesOf(cross) } : null,
      dot: dot ? visibleBounds(dot) : null,
      accuracy: accBox
        ? {
            cx: accBox.x + accBox.width / 2,
            cy: accBox.y + accBox.height / 2,
            r: Math.max(accBox.width, accBox.height) / 2,
          }
        : null,
      sunLine,
      floating: floating().map((f) => paintBox(f.el)),
    };
  };

  /** The rounded-corner radii of an element's border box, in px (steps 101, 136, 230), each taken
   *  as a circle of the smaller of its two radii; percentages are of the box's width and height,
   *  and a radius is at most half the box's smaller side. */
  const cornerRadii = (el: Element): [number, number, number, number] => {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const len = (v: string, of: number): number => (v.endsWith('%') ? (parseFloat(v) * of) / 100 : parseFloat(v) || 0);
    return [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius].map(
      (v) => {
        const [h = '0', vert = h] = v.trim().split(/\s+/);
        return Math.min(len(h, r.width), len(vert, r.height), r.width / 2, r.height / 2);
      },
    ) as [number, number, number, number];
  };

  /**
   * Step 132: the texts of the current screen that are truncated or cut off. Truncated: an
   * element that shows an ellipsis (`text-overflow: ellipsis` with content wider than its box) or a
   * line clamp with content taller than its box. Cut off: a line box of a text that reaches more
   * than 0.5 pt outside an ancestor that clips without scrolling (overflow hidden or clip) on that
   * axis, or outside the window where the document does not scroll that way; text inside a scroll
   * container is whole when it lies within the container's scrollable content (UI-47). Text in an element of
   * 1 px or less that clips (a screen-reader-only text) is not on the screen. The debug box's
   * lower lines are let off: lines that it cuts at its bottom (UI-21).
   */
  const cutTexts = (): string[] => {
    const problems: string[] = [];
    const debugBox = byTestId('debug-box').filter(shown)[0] ?? null;
    const doc = document.scrollingElement ?? document.documentElement;
    const docScrollsX = doc.scrollWidth > doc.clientWidth + 0.5 && getComputedStyle(doc).overflowX !== 'hidden';
    const docScrollsY = doc.scrollHeight > doc.clientHeight + 0.5 && getComputedStyle(doc).overflowY !== 'hidden';
    for (const e of document.body.querySelectorAll('*')) {
      if (!shown(e)) continue;
      const s = getComputedStyle(e);
      if (s.textOverflow === 'ellipsis' && s.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 0.5) {
        problems.push(`${describeElement(e)} is truncated with an ellipsis`);
      }
      const clamp = (s as unknown as Record<string, string>)['webkitLineClamp'] ?? 'none';
      if (clamp !== 'none' && e.scrollHeight > e.clientHeight + 0.5)
        problems.push(`${describeElement(e)} is clamped to ${clamp} lines`);
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const parent = n.parentElement;
      if (!parent || !(n.textContent ?? '').trim() || !shown(parent)) continue;
      if (parent.closest('script, style, noscript, template')) continue;
      // The clips of the ancestors on each axis. A scroll container (overflow auto or scroll) does
      // not cut what it can scroll into view (UI-47): on that axis the text is whole when it lies
      // within the container's scrollable content, and the clips above the container (the window
      // too) apply to the container's box, not to the text inside it.
      let [left, top, right, bottom] = [-Infinity, -Infinity, Infinity, Infinity];
      let [lockedX, lockedY] = [false, false];
      let srOnly = false;
      let debugBottom: number | null = null;
      for (let a: Element | null = parent; a && a !== document.documentElement; a = a.parentElement) {
        const st = getComputedStyle(a);
        const r = a.getBoundingClientRect();
        const clipsX = st.overflowX === 'hidden' || st.overflowX === 'clip';
        const clipsY = st.overflowY === 'hidden' || st.overflowY === 'clip';
        const scrollsX = (st.overflowX === 'auto' || st.overflowX === 'scroll') && a.scrollWidth > a.clientWidth + 0.5;
        const scrollsY =
          (st.overflowY === 'auto' || st.overflowY === 'scroll') && a.scrollHeight > a.clientHeight + 0.5;
        if ((clipsX || clipsY || st.clip !== 'auto') && (r.width <= 1 || r.height <= 1)) srOnly = true;
        if (a === debugBox) debugBottom = r.bottom;
        const [cl, ct] = [r.left + a.clientLeft, r.top + a.clientTop];
        if (!lockedX) {
          if (scrollsX) {
            left = Math.max(left, cl - a.scrollLeft);
            right = Math.min(right, cl - a.scrollLeft + a.scrollWidth);
            lockedX = true;
          } else if (clipsX) {
            left = Math.max(left, cl);
            right = Math.min(right, cl + a.clientWidth);
          }
        }
        if (!lockedY) {
          if (scrollsY) {
            top = Math.max(top, ct - a.scrollTop);
            bottom = Math.min(bottom, ct - a.scrollTop + a.scrollHeight);
            lockedY = true;
          } else if (clipsY) {
            top = Math.max(top, ct);
            bottom = Math.min(bottom, ct + a.clientHeight);
          }
        }
      }
      // The window cuts what the document does not scroll, and what no scroll container has taken.
      if (!lockedX && !docScrollsX) [left, right] = [Math.max(left, 0), Math.min(right, innerWidth)];
      if (!lockedY && !docScrollsY) [top, bottom] = [Math.max(top, 0), Math.min(bottom, innerHeight)];
      if (srOnly) continue;
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        if (r.width === 0 && r.height === 0) continue;
        const cutBelow = r.bottom > bottom + 0.5 && !(debugBottom !== null && bottom >= debugBottom - 0.5);
        if (r.left < left - 0.5 || r.right > right + 0.5 || r.top < top - 0.5 || cutBelow) {
          problems.push(`"${(n.textContent ?? '').trim().slice(0, 40)}" in ${describeElement(parent)} is cut off`);
          break;
        }
      }
    }
    return problems;
  };

  return {
    SCREENS,
    byTestId,
    rendered,
    shown,
    onCurrentScreen,
    currentScreen: () => currentScreen()?.getAttribute('data-testid') ?? null,
    visibleText,
    lines,
    wrappedLines,
    box,
    marked,
    visibleBounds,
    touchBox,
    operated,
    find,
    scroller,
    tapPoint,
    clipOf,
    fullyVisibleProblem,
    underlineCounts,
    openDialogs,
    strayControls,
    describeElement,
    paintBox,
    floating: () => floating().map((f) => f.id),
    mapMarks,
    cornerRadii,
    overflowing,
    cutTexts,
    CONTROL_SELECTOR,
  };
}

export type BddHelpers = ReturnType<typeof pageHelpers>;

declare global {
  interface Window {
    __sunshineBddHelpers?: BddHelpers;
  }
}

/** The init script that installs the helpers in every page load. */
export const installHelpersScript = `window.__sunshineBddHelpers = (${pageHelpers.toString()})();`;
