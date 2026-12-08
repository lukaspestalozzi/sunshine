// Functions that run in the page (page.evaluate) to read elements as the steps define them
// (STEPS.md "Elements, positions and values"): an element by its test id of UI-49, its visible
// text without its icons, its lines as laid out, its visible bounds, its touch box. Each function
// is self-contained, as Playwright serializes it. Part of the step definitions (trust-critical,
// PROJ-3).

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Everything a step reads about one element, in one round trip. */
export interface ElementInfo {
  found: boolean;
  shown: boolean;
  text: string;
  lines: string[];
  box: Box | null;
  enabled: boolean;
  selected: boolean;
  focused: boolean;
  isTextField: boolean;
  fieldValue: string | null;
  placeholder: string | null;
  attrs: Record<string, string>;
}

/**
 * Reads the element with this test id. Defined as one function, with its helpers inside, because
 * page.evaluate serializes a single function.
 */
export function readElement(id: string): ElementInfo {
  const all = Array.from(document.querySelectorAll(`[data-testid="${CSS.escape(id)}"]`)) as HTMLElement[];
  const winW = window.innerWidth;
  const winH = window.innerHeight;

  function scrollableAncestor(el: Element): boolean {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX) && (p.scrollHeight > p.clientHeight || p.scrollWidth > p.clientWidth)) return true;
    }
    return false;
  }
  function isShown(el: HTMLElement): boolean {
    if (!el.isConnected) return false;
    if (!(el as any).checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) {
      // An element without a box of its own (display: contents) is shown when a child is.
      if (getComputedStyle(el).display !== 'contents') return false;
      return Array.from(el.children).some((c) => isShown(c as HTMLElement));
    }
    const inWindow = r.right > 0 && r.bottom > 0 && r.left < winW && r.top < winH;
    return inWindow || scrollableAncestor(el);
  }
  const el = all.find(isShown) ?? all[0];
  const empty: ElementInfo = {
    found: false, shown: false, text: '', lines: [], box: null, enabled: false, selected: false, focused: false,
    isTextField: false, fieldValue: null, placeholder: null, attrs: {},
  };
  if (!el) return empty;

  const BLOCK = /^(block|flex|grid|list-item|table|table-row|table-cell|table-caption|flow-root|inline-flex|inline-grid)$/;
  function isIcon(n: Element): boolean {
    return n.hasAttribute('data-icon');
  }
  /** The visible text in DOM order, icons left out, blocks and line breaks as white space. */
  function visibleText(root: Element): string {
    let out = '';
    const walk = (n: Node) => {
      if (n.nodeType === Node.TEXT_NODE) {
        const p = n.parentElement;
        if (p && (p as any).checkVisibility({ visibilityProperty: true })) out += n.nodeValue ?? '';
        return;
      }
      if (n.nodeType !== Node.ELEMENT_NODE) return;
      const e = n as Element;
      if (isIcon(e)) return;
      const tag = e.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEMPLATE') return;
      const cs = getComputedStyle(e);
      if (cs.display === 'none') return;
      if (tag === 'BR') {
        out += '\n';
        return;
      }
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const parentDisplay = e.parentElement ? getComputedStyle(e.parentElement).display : '';
      const block = BLOCK.test(cs.display) || /flex|grid/.test(parentDisplay);
      if (block) out += '\n';
      e.childNodes.forEach(walk);
      if (block) out += '\n';
    };
    walk(root);
    return out.replace(/\s+/g, ' ').trim();
  }
  /** The lines of the element's text as laid out: characters grouped by their line boxes. */
  function layoutLines(root: Element): string[] {
    const debugLines = Array.from(root.querySelectorAll('[data-debug-line]')).filter(
      (d) => getComputedStyle(d).display !== 'none',
    );
    if (debugLines.length) return debugLines.map((d) => visibleText(d));
    const chars: { ch: string; top: number; bottom: number }[] = [];
    const range = document.createRange();
    const walk = (n: Node) => {
      if (n.nodeType === Node.TEXT_NODE) {
        const p = n.parentElement;
        if (!p || !(p as any).checkVisibility({ visibilityProperty: true })) return;
        const s = n.nodeValue ?? '';
        for (let i = 0; i < s.length; i++) {
          const cp = s.codePointAt(i)!;
          const len = cp > 0xffff ? 2 : 1;
          range.setStart(n, i);
          range.setEnd(n, i + len);
          const rects = Array.from(range.getClientRects()).filter((r) => r.height > 0);
          const ch = s.slice(i, i + len);
          if (rects.length) chars.push({ ch, top: rects[0].top, bottom: rects[0].bottom });
          else if (/\s/.test(ch)) chars.push({ ch: ' ', top: NaN, bottom: NaN });
          i += len - 1;
        }
        return;
      }
      if (n.nodeType !== Node.ELEMENT_NODE) return;
      const e = n as Element;
      if (isIcon(e) || getComputedStyle(e).display === 'none') return;
      if (e.tagName === 'BR') {
        chars.push({ ch: ' ', top: NaN, bottom: NaN });
        return;
      }
      e.childNodes.forEach(walk);
    };
    walk(root);
    const lines: { text: string; top: number; bottom: number }[] = [];
    for (const c of chars) {
      const cur = lines[lines.length - 1];
      if (Number.isNaN(c.top)) {
        if (cur) cur.text += ' ';
        continue;
      }
      const mid = (c.top + c.bottom) / 2;
      if (!cur || mid > cur.bottom || mid < cur.top) lines.push({ text: c.ch, top: c.top, bottom: c.bottom });
      else {
        cur.text += c.ch;
        cur.top = Math.min(cur.top, c.top);
        cur.bottom = Math.max(cur.bottom, c.bottom);
      }
    }
    return lines.map((l) => l.text.replace(/\s+/g, ' ').trim()).filter((t) => t.length > 0);
  }
  const field = (el.matches('input, textarea, [contenteditable="true"]')
    ? el
    : el.querySelector('input:not([type=hidden]), textarea, [contenteditable="true"]')) as HTMLInputElement | null;
  const textField = !!field && (field.tagName === 'TEXTAREA' || field.isContentEditable || /^(text|search|email|url|tel|)$/.test(field.type ?? ''));
  const control = (el.matches('input, [role=switch], [role=radio], [role=checkbox], [role=tab], [aria-checked], [aria-selected], [aria-pressed]')
    ? el
    : el.querySelector('input[type=checkbox], input[type=radio], [role=switch], [role=radio], [role=checkbox], [aria-checked], [aria-selected], [aria-pressed]')) as HTMLInputElement | null;
  let selected = false;
  if (control) {
    selected =
      control.getAttribute('aria-checked') === 'true' ||
      control.getAttribute('aria-selected') === 'true' ||
      control.getAttribute('aria-pressed') === 'true' ||
      (control.tagName === 'INPUT' && control.checked);
  }
  const disabled =
    (el as any).disabled === true ||
    el.getAttribute('aria-disabled') === 'true' ||
    !!el.closest('[inert], fieldset[disabled]') ||
    getComputedStyle(el).pointerEvents === 'none';
  const r = el.getBoundingClientRect();
  const active = document.activeElement;
  const attrs: Record<string, string> = {};
  for (const a of Array.from(el.attributes)) attrs[a.name] = a.value;
  const shown = isShown(el);
  return {
    found: true,
    shown,
    text: field && el === field ? (field.value ?? field.textContent ?? '') : visibleText(el),
    lines: shown ? layoutLines(el) : [],
    box: { x: r.x, y: r.y, width: r.width, height: r.height },
    enabled: !disabled,
    selected,
    focused: !!active && (active === el || el.contains(active)),
    isTextField: textField,
    fieldValue: field ? (field.isContentEditable ? field.textContent : field.value) : null,
    placeholder: field ? field.getAttribute('placeholder') : null,
    attrs,
  };
}

/**
 * The touch box of the element (UI-45): the union of the boxes of the element and of its
 * descendants that take pointer events (an extended touch target is a real element, SEAMS.md),
 * when a tap at its centre reaches the element. Null when nothing of it can be tapped.
 */
export function touchBox(arg: { id: string; margin: number }): Box | null {
  const el = document.querySelector(`[data-testid="${CSS.escape(arg.id)}"]`);
  if (!el) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const e of [el, ...Array.from(el.querySelectorAll('*'))]) {
    const cs = getComputedStyle(e);
    if (cs.pointerEvents === 'none' || cs.display === 'none' || cs.visibility === 'hidden') continue;
    for (const r of Array.from(e.getClientRects())) {
      if (r.width <= 0 || r.height <= 0) continue;
      minX = Math.min(minX, r.left);
      minY = Math.min(minY, r.top);
      maxX = Math.max(maxX, r.right);
      maxY = Math.max(maxY, r.bottom);
    }
  }
  if (minX === Infinity) return null;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const hit = document.elementFromPoint(cx, cy);
  if (!hit || !(hit === el || el.contains(hit))) {
    void arg.margin;
    return null;
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** The element itself, or else its first descendant, that scrolls vertically (overflow-y auto or scroll). */
export function scrollInfo(id: string): { found: boolean; scrollHeight: number; clientHeight: number; scrollTop: number; scrollable: boolean } {
  const el = document.querySelector(`[data-testid="${CSS.escape(id)}"]`) as HTMLElement | null;
  if (!el) return { found: false, scrollHeight: 0, clientHeight: 0, scrollTop: 0, scrollable: false };
  const scrolls = (e: Element) => /(auto|scroll)/.test(getComputedStyle(e).overflowY);
  let target: HTMLElement = el;
  if (!scrolls(el)) {
    const inner = Array.from(el.querySelectorAll('*')).find(scrolls) as HTMLElement | undefined;
    if (inner) target = inner;
  }
  return {
    found: true,
    scrollHeight: target.scrollHeight,
    clientHeight: target.clientHeight,
    scrollTop: target.scrollTop,
    scrollable: scrolls(target),
  };
}

export function scrollElementBy(arg: { id: string; dy: number }): boolean {
  const el = document.querySelector(`[data-testid="${CSS.escape(arg.id)}"]`) as HTMLElement | null;
  if (!el) return false;
  const scrolls = (e: Element) => /(auto|scroll)/.test(getComputedStyle(e).overflowY);
  let target: HTMLElement = el;
  if (!scrolls(el)) {
    const inner = Array.from(el.querySelectorAll('*')).find(scrolls) as HTMLElement | undefined;
    if (inner) target = inner;
  }
  target.scrollBy({ top: arg.dy, behavior: 'instant' as ScrollBehavior });
  return true;
}

/** The typeface, size and weight of the element's first visible text. */
export function fontOf(id: string): { family: string; size: number; weight: number; loaded: boolean } | null {
  const el = document.querySelector(`[data-testid="${CSS.escape(id)}"]`);
  if (!el) return null;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let holder: Element = el;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const p = n.parentElement;
    if (!p || p.closest('[data-icon]') || !(n.nodeValue ?? '').trim()) continue;
    if (!(p as any).checkVisibility({ visibilityProperty: true })) continue;
    holder = p;
    break;
  }
  const cs = getComputedStyle(holder);
  const family = cs.fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '');
  const size = parseFloat(cs.fontSize);
  const weight = parseFloat(cs.fontWeight);
  let loaded = false;
  try {
    loaded = document.fonts.check(`${cs.fontStyle} ${weight} ${size}px "${family}"`, (holder.textContent ?? 'a').trim().slice(0, 1) || 'a');
  } catch {
    loaded = false;
  }
  return { family, size, weight, loaded };
}

/** The icon element of the element (itself or its first descendant with data-icon). */
export function iconInfo(id: string): { found: boolean; name: string | null; opacity: number; pulsing: boolean; names: string[] } {
  const el = document.querySelector(`[data-testid="${CSS.escape(id)}"]`) as HTMLElement | null;
  if (!el) return { found: false, name: null, opacity: 0, pulsing: false, names: [] };
  const icons = (el.matches('[data-icon]') ? [el] : []).concat(Array.from(el.querySelectorAll('[data-icon]')) as HTMLElement[]);
  const visible = icons.filter((i) => (i as any).checkVisibility({ opacityProperty: true, visibilityProperty: true }));
  const icon = visible[0] ?? icons[0];
  if (!icon) return { found: true, name: null, opacity: 0, pulsing: false, names: [] };
  let opacity = 1;
  for (let n: Element | null = icon; n; n = n.parentElement) {
    opacity *= parseFloat(getComputedStyle(n).opacity);
    if (n === el) break;
  }
  let pulsing = false;
  for (let n: Element | null = icon; n && !pulsing; n = n.parentElement) {
    for (const a of n.getAnimations()) {
      if (a.playState !== 'running') continue;
      const eff = a.effect as KeyframeEffect | null;
      const values = new Set((eff?.getKeyframes() ?? []).map((k) => k.opacity).filter((v) => v !== undefined && v !== null).map(String));
      if (values.size > 1) pulsing = true;
    }
    if (n === el) break;
  }
  return { found: true, name: icon.getAttribute('data-icon'), opacity, pulsing, names: visible.map((i) => i.getAttribute('data-icon') ?? '') };
}

/** Whether the element, or the nearest ancestor that says so, is a polite live region. */
export function liveRegion(id: string): string | null {
  const el = document.querySelector(`[data-testid="${CSS.escape(id)}"]`);
  if (!el) return null;
  for (let n: Element | null = el; n; n = n.parentElement) {
    const live = n.getAttribute('aria-live');
    if (live) return live;
    const role = n.getAttribute('role');
    if (role === 'status' || role === 'log') return 'polite';
    if (role === 'alert') return 'assertive';
  }
  return 'off';
}

/** Document order of elements by test id, relative to a container: -1 when absent or outside. */
export function orderInside(arg: { container: string; ids: string[] }): number[] {
  const c = document.querySelector(`[data-testid="${CSS.escape(arg.container)}"]`);
  if (!c) return arg.ids.map(() => -1);
  const all = Array.from(c.querySelectorAll('*'));
  return arg.ids.map((id) => {
    const e = c.querySelector(`[data-testid="${CSS.escape(id)}"]`);
    return e ? all.indexOf(e) : -1;
  });
}

/** The bounding box of the link with this visible text inside the element. */
export function linkBox(arg: { id: string; text: string }): Box | null {
  const el = document.querySelector(`[data-testid="${CSS.escape(arg.id)}"]`);
  if (!el) return null;
  const links = Array.from(el.querySelectorAll('a, [role=link]')) as HTMLElement[];
  const l = links.find((a) => (a.innerText ?? a.textContent ?? '').replace(/\s+/g, ' ').trim() === arg.text);
  if (!l) return null;
  l.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const rects = Array.from(l.getClientRects());
  const r = rects[0] ?? l.getBoundingClientRect();
  return { x: r.x, y: r.y, width: r.width, height: r.height };
}

/** Two message-loop turns of the page, so that work it queued in answer to an event has run. */
export function pageTick(): Promise<void> {
  return new Promise<void>((resolve) => {
    const ch = new MessageChannel();
    let n = 0;
    ch.port1.onmessage = () => {
      if (++n >= 2) {
        ch.port1.close();
        resolve();
      } else ch.port2.postMessage(0);
    };
    ch.port2.postMessage(0);
  });
}
