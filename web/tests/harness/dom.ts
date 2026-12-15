// What the harness reads in the page's document: whether an element is shown (step 100), its
// visible text (openspec/STEPS.md 3.4), the element of a text target (3.2), where it can be tapped
// (step 79). `domLibrary` is one self-contained function: the harness sends its source into the
// page, so it uses nothing from outside its own body.

export interface DomLibrary {
  shown(element: Element): boolean;
  visibleText(element: Element): string;
  /** The elements of a target under `root`, `root` itself included. */
  find(root: Element | Document, spec: { id?: string; text?: string }): Element[];
  /** A point of the element, in CSS px of the viewport, that a tap reaches; it scrolls the element into view
   *  first only when no part of it can be tapped where it is. */
  tapPoint(element: Element): { x: number; y: number } | { blocked: string };
  /** The test ids of the element and of the elements around it, the nearest first. */
  testIds(element: Element): string[];
}

export function domLibrary(): DomLibrary {
  const SKIPPED = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'TITLE', 'DESC', 'METADATA', 'HEAD']);
  const INLINE = /^(inline|inline-block|inline-flex|inline-grid|contents|ruby|ruby-text)$/;

  const rendered = (element: Element): boolean => {
    if (!element.isConnected) return false;
    const view = element.ownerDocument.defaultView;
    if (!view) return false;
    const check = (element as Element & { checkVisibility?: (options: object) => boolean }).checkVisibility;
    if (typeof check === 'function') {
      return check.call(element, { checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true });
    }
    for (let at: Element | null = element; at; at = at.parentElement) {
      const style = view.getComputedStyle(at);
      if (style.display === 'none' || style.opacity === '0') return false;
    }
    return view.getComputedStyle(element).visibility === 'visible';
  };

  const hasBox = (element: Element): boolean => {
    for (const rect of element.getClientRects()) if (rect.width > 0 && rect.height > 0) return true;
    return false;
  };

  // Step 100: on the screen and not hidden. An element without a box of its own (`display: contents`) is
  // shown when something inside it is.
  const shown = (element: Element): boolean => {
    if (!rendered(element)) return false;
    if (hasBox(element)) return true;
    const view = element.ownerDocument.defaultView;
    if (view?.getComputedStyle(element).display !== 'contents') return false;
    for (const child of element.children) if (shown(child)) return true;
    return (element.textContent ?? '').trim() !== '';
  };

  // 3.4: the text in reading order; a block (a line, a cell, a row) is a part, an inline run is none.
  const collect = (node: Node, out: string[]): void => {
    if (node.nodeType === 3) {
      out.push(node.nodeValue ?? '');
      return;
    }
    if (node.nodeType !== 1) return;
    const element = node as Element;
    const tag = element.tagName.toUpperCase();
    if (SKIPPED.has(tag)) return;
    const view = element.ownerDocument.defaultView;
    const style = view ? view.getComputedStyle(element) : null;
    if (style && (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse')) {
      // A hidden element may still hold visible ones (`visibility: visible` inside `hidden`).
      if (style.display === 'none') return;
      for (const child of element.childNodes) if (child.nodeType === 1) collect(child, out);
      return;
    }
    if (tag === 'BR') {
      out.push('\n');
      return;
    }
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      const field = element as HTMLInputElement;
      const type = (field.getAttribute('type') ?? 'text').toLowerCase();
      if (['hidden', 'checkbox', 'radio', 'range', 'file', 'color', 'image'].includes(type)) return;
      out.push('\n', field.value !== '' ? field.value : (field.getAttribute('placeholder') ?? ''), '\n');
      return;
    }
    if (tag === 'SELECT') {
      const select = element as HTMLSelectElement;
      out.push('\n', select.selectedOptions[0]?.textContent ?? '', '\n');
      return;
    }
    // A text of a drawing (SVG) is a line of its own.
    const block = tag === 'TEXT' || (style ? !INLINE.test(style.display) : false);
    if (block) out.push('\n');
    for (const child of element.childNodes) collect(child, out);
    if (block) out.push('\n');
  };

  const visibleText = (element: Element): string => {
    const out: string[] = [];
    collect(element, out);
    return out.join('').replace(/\s+/g, ' ').trim();
  };

  const squeezed = (text: string): string => text.replace(/\s+/g, '');

  const find = (root: Element | Document, spec: { id?: string; text?: string }): Element[] => {
    const all: Element[] = [];
    if (root.nodeType === 1) all.push(root as Element);
    for (const element of root.querySelectorAll('*')) all.push(element);
    if (spec.id !== undefined) return all.filter((element) => element.getAttribute('data-testid') === spec.id);
    const text = spec.text ?? '';
    const key = squeezed(text);
    // 3.2: the innermost element on the screen whose whole visible text it is.
    const holds = all.filter((element) => {
      const tag = element.tagName.toUpperCase();
      if (SKIPPED.has(tag) || tag === 'HTML' || tag === 'BODY') return false;
      const field = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (!field && !squeezed(element.textContent ?? '').includes(key)) return false;
      return shown(element) && visibleText(element) === text;
    });
    return holds.filter((element) => !holds.some((other) => other !== element && element.contains(other)));
  };

  const describe = (element: Element | null): string => {
    if (!element) return 'nothing';
    const id = element.getAttribute('data-testid');
    return id ? `#${id}` : `<${element.tagName.toLowerCase()}>`;
  };

  const hitAt = (element: Element, x: number, y: number): Element | null => {
    const hit = element.ownerDocument.elementFromPoint(x, y);
    return hit && (hit === element || element.contains(hit)) ? null : (hit ?? element.ownerDocument.documentElement);
  };

  const pointIn = (element: Element): { x: number; y: number } | { blocked: string } => {
    const view = element.ownerDocument.defaultView as Window;
    let blocked = 'it has no part inside the window';
    for (const rect of element.getClientRects()) {
      const left = Math.max(rect.left, 0);
      const right = Math.min(rect.right, view.innerWidth);
      const top = Math.max(rect.top, 0);
      const bottom = Math.min(rect.bottom, view.innerHeight);
      if (right - left <= 0 || bottom - top <= 0) continue;
      // The middle first, then a grid over the part that is inside the window.
      const shares = [0.5, 0.25, 0.75, 0.1, 0.9];
      for (const sy of shares) {
        for (const sx of shares) {
          const x = left + (right - left) * sx;
          const y = top + (bottom - top) * sy;
          const other = hitAt(element, x, y);
          if (other === null) return { x, y };
          blocked = `${describe(other)} covers it`;
        }
      }
    }
    return { blocked };
  };

  const tapPoint = (element: Element): { x: number; y: number } | { blocked: string } => {
    if (!shown(element)) return { blocked: 'it is not shown' };
    const where = pointIn(element);
    if ('x' in where) return where;
    element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    return pointIn(element);
  };

  const testIds = (element: Element): string[] => {
    const out: string[] = [];
    for (let at: Element | null = element; at; at = at.parentElement) {
      const id = at.getAttribute('data-testid');
      if (id) out.push(id);
    }
    return out;
  };

  return { shown, visibleText, find, tapPoint, testIds };
}

/** The name of the selector engine that finds a target (3.2); `world.ts` registers it. */
export const TARGET_ENGINE = 'sunshine';

/** The selector engine's script: an expression that gives the engine. */
export function targetEngineScript(): string {
  return `(() => {
    const dom = (${domLibrary.toString()})();
    const read = (selector) => JSON.parse(decodeURIComponent(selector));
    return {
      query: (root, selector) => dom.find(root, read(selector))[0] ?? null,
      queryAll: (root, selector) => dom.find(root, read(selector)),
    };
  })()`;
}

/** The selector of a target for the engine. */
export function targetSelector(spec: { id: string } | { text: string }): string {
  return `${TARGET_ENGINE}=${encodeURIComponent(JSON.stringify(spec))}`;
}

const calls = new Map<string, (element: Element) => unknown>();

/**
 * A function for `locator.evaluate` that calls a function of the library with the element. Playwright sends
 * a function into the page as its source, so this one is made from source and carries the library in its
 * own body.
 */
export function domCall<K extends keyof DomLibrary>(method: K): (element: Element) => ReturnType<DomLibrary[K]> {
  let call = calls.get(method);
  if (call === undefined) {
    call = new Function('element', `return (${domLibrary.toString()})().${method}(element);`) as (
      element: Element,
    ) => unknown;
    calls.set(method, call);
  }
  return call as (element: Element) => ReturnType<DomLibrary[K]>;
}
