// Roles, names, descriptions, values, states, announcements and the focus order (openspec/STEPS.md
// 6.10 and 6.15, D5.5), read from the DOM by the rules that assistive technology follows: the implicit
// roles of HTML-AAM, the accessible-name and description computation of AccName 1.2 (the rules that
// Playwright's `getByRole` and `ariaSnapshot` use), the values and live regions of WAI-ARIA 1.2.
// Package 02 wrote the interface; package 11 owns the file.
//
// The functions of `a11yLibrary` run in the page: the harness sends their source, so they use nothing
// from outside their own body. They cover what a website needs, not every corner of the standards:
// no shadow trees, no CSS generated content, no `aria-owns`.

import type { Locator } from '@playwright/test';
import { domLibrary } from './dom.ts';
import type { Target } from './params.ts';
import type { World, WorldPart } from './world.ts';

/** The states that a platform's accessibility carries for every user (10.3, last paragraph). */
export interface States {
  /** `:disabled`, or `aria-disabled="true"` on it or around it. */
  readonly disabled: boolean;
  /** `aria-checked`, `aria-selected` or `aria-pressed` is `true`, or the native control is checked or selected. */
  readonly selected: boolean;
  /** A switch (role `switch` or `checkbox`, or a toggle button with `aria-pressed`): on or off; null for any
   *  other element. */
  readonly switched: 'on' | 'off' | null;
  /** It is the document's active element. */
  readonly focused: boolean;
  /** Tab can reach it: its `tabIndex` is 0 or more and it is not disabled. */
  readonly focusable: boolean;
}

/** What makes an element a live region, from the nearest element around it (itself included) that is one. */
export interface Live {
  /** The region's politeness: `aria-live`, else the role's implicit one (`status`, `log`: polite; `alert`:
   *  assertive; `marquee`, `timer`: off); null when no element around it is a live region. */
  readonly politeness: 'polite' | 'assertive' | 'off' | null;
  /** The element that makes it one, for messages. */
  readonly region: string;
  /** Hidden from assistive technology (`aria-hidden="true"` on it or around it). */
  readonly hiddenFromAT: boolean;
  /** The keyboard focus is on it or inside it. */
  readonly holdsFocus: boolean;
}

export interface A11y extends WorldPart {
  /** The role of an element, as assistive technology gets it; null for an element without one. */
  role(target: Target): Promise<string | null>;
  /** The accessible name of an element. */
  name(target: Target): Promise<string>;
  /** The value that an element announces; null when it has none. */
  value(target: Target): Promise<string | null>;
  /** The accessible description of an element (AccName: `aria-describedby`, `aria-description`, `title`). */
  description(target: Target): Promise<string>;
  /** What the app has announced through its live regions since the scenario's start, in order. */
  announcements(): Promise<string[]>;
  /** The states of an element (steps 106 to 109). */
  states(target: Target): Promise<States>;
  /** The live region that an element lies in (step 190). */
  live(target: Target): Promise<Live>;
  /** The lower-case tag name of the element (step 224). */
  tag(target: Target): Promise<string>;
  /** Step 193: presses Tab from the start of the page until the focus reaches the element or something
   *  inside it; null when it does, else what the focus went through. */
  tabReach(target: Target): Promise<string | null>;
  /** Step 120: the elements on the screen that react to a tap or are announced as a control and are none of
   *  the targets nor inside one, each described for a message. Chromium only: the listeners are read with the
   *  DevTools protocol. */
  strayControls(targets: readonly Target[]): Promise<string[]>;
}

export interface A11yLibrary {
  role(element: Element): string | null;
  name(element: Element): string;
  description(element: Element): string;
  value(element: Element): string | null;
  /** The element itself, or, where the test id sits on a wrapper, the one element inside it that the user
   *  operates: the one control inside that lies inside no other test id. */
  operable(element: Element): Element;
  states(element: Element): States;
  live(element: Element): Live;
  /** A short description of an element for messages: its test id, else its tag with its role and name. */
  describe(element: Element | null): string;
  /** The deepest active element of the document. */
  active(document: Document): Element | null;
  /** See `A11y.strayControls`; `listeners` gives the types of the event listeners of an element. */
  strays(
    found: readonly (readonly Element[])[],
    listeners: ((element: Element) => readonly string[]) | null,
    shown: (element: Element) => boolean,
  ): string[];
}

export function a11yLibrary(): A11yLibrary {
  const ROLES = new Set(
    (
      'alert alertdialog application article banner blockquote button caption cell checkbox code columnheader ' +
      'combobox complementary contentinfo definition deletion dialog directory document emphasis feed figure form ' +
      'generic grid gridcell group heading img insertion link list listbox listitem log main mark marquee math ' +
      'menu menubar menuitem menuitemcheckbox menuitemradio meter navigation none note option paragraph ' +
      'presentation progressbar radio radiogroup region row rowgroup rowheader scrollbar search searchbox ' +
      'separator slider spinbutton status strong subscript superscript switch tab table tablist tabpanel term ' +
      'textbox time timer toolbar tooltip tree treegrid treeitem'
    ).split(' '),
  );
  const FROM_CONTENT = new Set(
    (
      'button cell checkbox columnheader gridcell heading link menuitem menuitemcheckbox menuitemradio option ' +
      'radio row rowheader switch tab tooltip treeitem'
    ).split(' '),
  );
  const CONTROLS = new Set(
    (
      'button link checkbox radio switch slider spinbutton textbox searchbox combobox listbox menuitem ' +
      'menuitemcheckbox menuitemradio tab option scrollbar application'
    ).split(' '),
  );
  const RANGES = new Set(['slider', 'spinbutton', 'scrollbar', 'progressbar', 'meter']);
  const FIELDS = new Set(['textbox', 'searchbox', 'combobox']);
  const INLINE = /^(inline|inline-block|inline-flex|inline-grid|contents)$/;
  const TAP = [
    'click',
    'dblclick',
    'auxclick',
    'pointerdown',
    'pointerup',
    'mousedown',
    'mouseup',
    'touchstart',
    'touchend',
  ];

  const tagOf = (element: Element): string => element.tagName.toLowerCase();
  const attr = (element: Element, name: string): string | null => element.getAttribute(name);
  const style = (element: Element): CSSStyleDeclaration | null =>
    element.ownerDocument.defaultView?.getComputedStyle(element) ?? null;

  const hiddenFromAT = (element: Element): boolean => element.closest('[aria-hidden="true"]') !== null;

  const hidden = (element: Element): boolean => {
    if (hiddenFromAT(element)) return true;
    for (let at: Element | null = element; at; at = at.parentElement) {
      if (style(at)?.display === 'none') return true;
    }
    const s = style(element);
    return s !== null && (s.visibility === 'hidden' || s.visibility === 'collapse');
  };

  const implicitRole = (element: Element): string | null => {
    const tag = tagOf(element);
    switch (tag) {
      case 'a':
      case 'area':
        return element.hasAttribute('href') ? 'link' : 'generic';
      case 'button':
        return 'button';
      case 'input': {
        const type = (attr(element, 'type') ?? 'text').toLowerCase();
        const list = element.hasAttribute('list');
        if (['button', 'submit', 'reset', 'image'].includes(type)) return 'button';
        if (type === 'checkbox') return 'checkbox';
        if (type === 'radio') return 'radio';
        if (type === 'range') return 'slider';
        if (type === 'number') return 'spinbutton';
        if (type === 'search') return list ? 'combobox' : 'searchbox';
        if (['text', 'email', 'tel', 'url', ''].includes(type)) return list ? 'combobox' : 'textbox';
        if (type === 'hidden') return null;
        return 'textbox';
      }
      case 'select':
        return (element as HTMLSelectElement).multiple || (element as HTMLSelectElement).size > 1
          ? 'listbox'
          : 'combobox';
      case 'textarea':
        return 'textbox';
      case 'h1':
      case 'h2':
      case 'h3':
      case 'h4':
      case 'h5':
      case 'h6':
        return 'heading';
      case 'dialog':
        return 'dialog';
      case 'img':
        return attr(element, 'alt') === '' ? 'presentation' : 'img';
      case 'ul':
      case 'ol':
      case 'menu':
        return 'list';
      case 'li':
        return 'listitem';
      case 'nav':
        return 'navigation';
      case 'main':
        return 'main';
      case 'aside':
        return 'complementary';
      case 'article':
        return 'article';
      case 'fieldset':
      case 'details':
      case 'optgroup':
        return 'group';
      case 'output':
        return 'status';
      case 'progress':
        return 'progressbar';
      case 'meter':
        return 'meter';
      case 'option':
        return 'option';
      case 'hr':
        return 'separator';
      case 'p':
        return 'paragraph';
      case 'table':
        return 'table';
      case 'tr':
        return 'row';
      case 'td':
        return 'cell';
      case 'th':
        return 'columnheader';
      case 'form':
        return element.hasAttribute('aria-label') || element.hasAttribute('aria-labelledby') ? 'form' : null;
      case 'section':
        return element.hasAttribute('aria-label') || element.hasAttribute('aria-labelledby') ? 'region' : 'generic';
      case 'header':
        return element.closest('article, aside, main, nav, section') ? 'generic' : 'banner';
      case 'footer':
        return element.closest('article, aside, main, nav, section') ? 'generic' : 'contentinfo';
      case 'svg':
        return 'img';
      case 'div':
      case 'span':
        return 'generic';
      default:
        return null;
    }
  };

  const role = (element: Element): string | null => {
    const explicit = (attr(element, 'role') ?? '').trim().toLowerCase();
    for (const token of explicit.split(/\s+/)) if (ROLES.has(token)) return token;
    return implicitRole(element);
  };

  const fieldValue = (element: Element): string => {
    const tag = tagOf(element);
    if (tag === 'input' || tag === 'textarea') return (element as HTMLInputElement).value;
    if (tag === 'select') return (element as HTMLSelectElement).selectedOptions[0]?.textContent ?? '';
    return element.textContent ?? '';
  };

  const value = (element: Element): string | null => {
    const r = role(element);
    const text = attr(element, 'aria-valuetext');
    if (text !== null && text.trim() !== '') return text;
    if (r !== null && RANGES.has(r)) {
      const now = attr(element, 'aria-valuenow');
      if (now !== null && now.trim() !== '') return now;
      const tag = tagOf(element);
      if (tag === 'input' || tag === 'progress' || tag === 'meter') return String((element as HTMLInputElement).value);
      return null;
    }
    if (r !== null && FIELDS.has(r)) return fieldValue(element);
    return null;
  };

  interface Context {
    readonly root: Element;
    readonly visited: Set<Element>;
    readonly referenced: boolean;
    readonly recursing: boolean;
    readonly showHidden: boolean;
  }

  const refs = (element: Element, name: string): Element[] => {
    const ids = (attr(element, name) ?? '').trim().split(/\s+/).filter(Boolean);
    const doc = element.ownerDocument;
    return ids.map((id) => doc.getElementById(id)).filter((e): e is HTMLElement => e !== null);
  };

  const fromRefs = (elements: readonly Element[], ctx: Context): string =>
    elements
      .map((ref) => text(ref, { ...ctx, referenced: true, recursing: true, showHidden: ctx.showHidden || hidden(ref) }))
      .join(' ');

  const native = (element: Element, ctx: Context): string => {
    const tag = tagOf(element);
    const sub = { ...ctx, recursing: true };
    if (tag === 'input') {
      const type = (attr(element, 'type') ?? 'text').toLowerCase();
      if (['button', 'submit', 'reset'].includes(type)) {
        const v = attr(element, 'value');
        if (v !== null && v !== '') return v;
        return type === 'submit' ? 'Submit' : type === 'reset' ? 'Reset' : '';
      }
      if (type === 'image') return attr(element, 'alt') ?? attr(element, 'value') ?? 'Submit';
    }
    if (tag === 'input' || tag === 'select' || tag === 'textarea') {
      const labels = (element as HTMLInputElement).labels;
      const named = labels ? [...labels].map((label) => text(label, sub)).join(' ') : '';
      if (named.trim() !== '') return named;
      const title = attr(element, 'title');
      if (title !== null && title.trim() !== '') return title;
      return attr(element, 'placeholder') ?? attr(element, 'aria-placeholder') ?? '';
    }
    if (tag === 'img' || tag === 'area') return attr(element, 'alt') ?? '';
    const first = (selector: string): Element | null => {
      for (const child of element.children) if (child.matches(selector)) return child;
      return null;
    };
    if (tag === 'fieldset') {
      const legend = first('legend');
      return legend ? text(legend, sub) : '';
    }
    if (tag === 'figure') {
      const caption = first('figcaption');
      return caption ? text(caption, sub) : '';
    }
    if (tag === 'table') {
      const caption = first('caption');
      return caption ? text(caption, sub) : '';
    }
    if (tag === 'svg') {
      const title = first('title');
      return title ? (title.textContent ?? '') : '';
    }
    return '';
  };

  // AccName 1.2, section 4.3.2: the text alternative of a node.
  const text = (node: Node, ctx: Context): string => {
    if (node.nodeType === 3) return node.nodeValue ?? '';
    if (node.nodeType !== 1) return '';
    const element = node as Element;
    if (ctx.visited.has(element)) return '';
    ctx.visited.add(element);
    if (['script', 'style', 'template', 'noscript'].includes(tagOf(element))) return '';
    // 2A: hidden, unless reached through a reference.
    if (!ctx.showHidden && hidden(element)) return '';
    // 2B: aria-labelledby, once.
    if (!ctx.referenced) {
      const labelledBy = refs(element, 'aria-labelledby');
      if (labelledBy.length > 0) {
        const named = fromRefs(labelledBy, ctx);
        if (named.trim() !== '') return named;
      }
    }
    const r = role(element);
    // 2C: an embedded control inside the name of another element gives its value.
    if (ctx.recursing && element !== ctx.root && r !== null) {
      if (FIELDS.has(r) || r === 'listbox') return fieldValue(element);
      if (RANGES.has(r)) return value(element) ?? '';
    }
    // 2D: aria-label.
    const label = attr(element, 'aria-label');
    if (label !== null && label.trim() !== '') return label;
    // 2E: the host language's own label.
    if (r !== 'none' && r !== 'presentation') {
      const own = native(element, ctx);
      if (own.trim() !== '') return own;
    }
    // 2F: the name from the content.
    if ((r !== null && FROM_CONTENT.has(r)) || ctx.recursing) {
      let out = '';
      for (const child of element.childNodes) {
        const part = text(child, { ...ctx, recursing: true });
        const block = child.nodeType === 1 && !INLINE.test(style(child as Element)?.display ?? 'inline');
        out += block ? ` ${part} ` : part;
      }
      if (out.trim() !== '') return out;
    }
    // 2I: the tooltip.
    const title = attr(element, 'title');
    if (title !== null && title.trim() !== '' && !(ctx.recursing && element !== ctx.root)) return title;
    return '';
  };

  const flat = (s: string): string => s.replace(/\s+/g, ' ').trim();

  const name = (element: Element): string =>
    flat(text(element, { root: element, visited: new Set(), referenced: false, recursing: false, showHidden: false }));

  const description = (element: Element): string => {
    const ctx: Context = {
      root: element,
      visited: new Set([element]),
      referenced: true,
      recursing: true,
      showHidden: false,
    };
    const describedBy = refs(element, 'aria-describedby');
    if (describedBy.length > 0) {
      const described = flat(fromRefs(describedBy, ctx));
      if (described !== '') return described;
    }
    const own = attr(element, 'aria-description');
    if (own !== null && own.trim() !== '') return flat(own);
    const title = attr(element, 'title');
    if (title !== null && flat(title) !== '' && flat(title) !== name(element)) return flat(title);
    return '';
  };

  const isControl = (element: Element): boolean => {
    const r = role(element);
    return r !== null && CONTROLS.has(r);
  };

  const operable = (element: Element): Element => {
    if (isControl(element)) return element;
    const inside = [...element.querySelectorAll('*')].filter((e) => {
      if (!isControl(e)) return false;
      for (let at: Element | null = e; at && at !== element; at = at.parentElement) {
        if (at.hasAttribute('data-testid')) return false;
      }
      return true;
    });
    return inside.length === 1 ? (inside[0] as Element) : element;
  };

  const active = (document: Document): Element | null => {
    let at: Element | null = document.activeElement;
    while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
    return at;
  };

  const states = (element: Element): States => {
    const is = (name: string): boolean => attr(element, name) === 'true';
    const tag = tagOf(element);
    const input = tag === 'input' ? (element as HTMLInputElement) : null;
    const nativeChecked = input !== null && ['checkbox', 'radio'].includes(input.type) && input.checked;
    const r = role(element);
    let switched: 'on' | 'off' | null = null;
    if (r === 'switch' || r === 'checkbox' || r === 'menuitemcheckbox') {
      const checked = attr(element, 'aria-checked');
      if (checked !== null) switched = checked === 'true' ? 'on' : 'off';
      else if (input !== null && input.type === 'checkbox') switched = input.checked ? 'on' : 'off';
    } else if (r === 'button' && attr(element, 'aria-pressed') !== null) {
      switched = is('aria-pressed') ? 'on' : 'off';
    }
    return {
      disabled: element.matches(':disabled') || element.closest('[aria-disabled="true"]') !== null,
      selected:
        is('aria-checked') ||
        is('aria-selected') ||
        is('aria-pressed') ||
        nativeChecked ||
        (tag === 'option' && (element as HTMLOptionElement).selected),
      switched,
      focused: active(element.ownerDocument) === element,
      focusable: (element as HTMLElement).tabIndex >= 0 && !element.matches(':disabled'),
    };
  };

  const describe = (element: Element | null): string => {
    if (!element) return 'nothing';
    const id = attr(element, 'data-testid');
    if (id) return `#${id}`;
    const r = role(element);
    const n = name(element);
    const inside = element.parentElement?.closest('[data-testid]');
    return `<${tagOf(element)}>${r ? ` (${r}${n ? ` "${n}"` : ''})` : n ? ` "${n}"` : ''}${
      inside ? ` in #${attr(inside, 'data-testid')}` : ''
    }`;
  };

  const live = (element: Element): Live => {
    const IMPLICIT: Record<string, 'polite' | 'assertive' | 'off'> = {
      status: 'polite',
      log: 'polite',
      alert: 'assertive',
      marquee: 'off',
      timer: 'off',
    };
    const focus = active(element.ownerDocument);
    const holdsFocus = focus !== null && (focus === element || element.contains(focus));
    for (let at: Element | null = element; at; at = at.parentElement) {
      const explicit = (attr(at, 'aria-live') ?? '').trim().toLowerCase();
      const r = role(at);
      if (explicit === 'polite' || explicit === 'assertive' || explicit === 'off') {
        return { politeness: explicit, region: describe(at), hiddenFromAT: hiddenFromAT(element), holdsFocus };
      }
      if (r !== null && r in IMPLICIT) {
        return {
          politeness: IMPLICIT[r] ?? null,
          region: describe(at),
          hiddenFromAT: hiddenFromAT(element),
          holdsFocus,
        };
      }
    }
    return { politeness: null, region: 'none', hiddenFromAT: hiddenFromAT(element), holdsFocus };
  };

  const strays = (
    found: readonly (readonly Element[])[],
    listeners: ((element: Element) => readonly string[]) | null,
    shown: (element: Element) => boolean,
  ): string[] => {
    const targets = found.flat();
    const doc = targets[0]?.ownerDocument ?? (globalThis as unknown as { document: Document }).document;
    const out: string[] = [];
    for (const element of doc.body.querySelectorAll('*')) {
      if (targets.some((t) => t === element || t.contains(element))) continue;
      if (element.closest('[inert]') || !shown(element)) continue;
      const r = role(element);
      const reasons: string[] = [];
      if (r !== null && CONTROLS.has(r) && r !== 'application') reasons.push(`announced as ${r}`);
      // A container of a target is no control for its listeners: a tap on it lands on the target.
      if (!targets.some((t) => element.contains(t))) {
        const types = listeners ? listeners(element) : [];
        const tap = types.filter((type) => TAP.includes(type));
        if (element.hasAttribute('onclick') && !tap.includes('click')) tap.push('click');
        if (tap.length > 0) reasons.push(`reacts to ${tap.join(', ')}`);
      }
      if (reasons.length > 0) out.push(`${describe(element)}: ${reasons.join('; ')}`);
    }
    return out;
  };

  return { role, name, description, value, operable, states, live, describe, active, strays };
}

const calls = new Map<string, (element: Element) => unknown>();

/** A function for `locator.evaluate` that calls a function of the library with the element, after the
 *  operable element of a wrapper is taken when `operable` is true. */
function a11yCall<K extends 'role' | 'name' | 'description' | 'value' | 'states' | 'live'>(
  method: K,
  operable: boolean,
): (element: Element) => ReturnType<A11yLibrary[K]> {
  const key = `${method}:${operable}`;
  let call = calls.get(key);
  if (call === undefined) {
    call = new Function(
      'element',
      `const a = (${a11yLibrary.toString()})(); return a.${method}(${operable ? 'a.operable(element)' : 'element'});`,
    ) as (element: Element) => unknown;
    calls.set(key, call);
  }
  return call as (element: Element) => ReturnType<A11yLibrary[K]>;
}

/** The longest run of Tab presses that step 193 makes before it gives up. */
export const TAB_LIMIT = 400;

/** The written `{role}` of 3.3 as the ARIA roles that it stands for on the web. */
export function rolesOf(written: string): readonly string[] {
  switch (written) {
    case 'a button':
      return ['button'];
    case 'a switch':
      return ['switch'];
    case 'a slider':
      return ['slider'];
    // INFO-5, D8 decision 10: on the web the time tape is a `role="slider"`.
    case 'an adjustable control':
      return ['slider'];
    case 'a link':
      return ['link'];
    case 'a heading':
      return ['heading'];
    // An `<input type="search">` is a searchbox, any other one-line field a textbox.
    case 'a text field':
      return ['textbox', 'searchbox'];
    case 'a group of single choices':
      return ['radiogroup'];
    default:
      throw new Error(`"${written}" is no {role} of openspec/STEPS.md 3.3`);
  }
}

export function createA11y(world: World): A11y {
  const one = (target: Target): Promise<Locator> => world.one(target);
  const announced: string[] = [];
  const read = async <K extends 'role' | 'name' | 'description' | 'value' | 'states' | 'live'>(
    target: Target,
    method: K,
    operable = true,
  ): Promise<ReturnType<A11yLibrary[K]>> => (await one(target)).evaluate(a11yCall(method, operable));

  return {
    role: (target) => read(target, 'role'),
    name: (target) => read(target, 'name'),
    value: (target) => read(target, 'value'),
    description: (target) => read(target, 'description'),
    states: (target) => read(target, 'states'),
    live: (target) => read(target, 'live', false),
    async tag(target) {
      const locator = await one(target);
      return locator.evaluate(
        new Function('element', `return (${a11yLibrary.toString()})().operable(element).tagName.toLowerCase();`) as (
          element: Element,
        ) => string,
      );
    },

    async announcements() {
      if (world.running) {
        const page = world.page;
        const fresh = await page.evaluate(() => {
          const record = (window as unknown as { __sunshineLive?: { said: string[] } }).__sunshineLive;
          return record ? record.said.splice(0) : [];
        });
        announced.push(...fresh);
      }
      return [...announced];
    },

    async tabReach(target) {
      const locator = await one(target);
      const element = await locator.elementHandle();
      if (element === null) throw new Error('the element left the page');
      const page = world.page;
      const library = `(${a11yLibrary.toString()})()`;
      // A probe that can take the focus, first in the page or in the open modal dialog: Tab from it is Tab
      // from the start of the page. The focus goes back where it was afterwards.
      await page.evaluate(`(() => {
        const doc = document;
        const probe = doc.createElement('span');
        probe.tabIndex = -1;
        probe.setAttribute('data-sunshine-probe', '');
        probe.style.cssText = 'position: fixed; left: 0; top: 0; width: 1px; height: 1px; opacity: 0; pointer-events: none';
        const modal = [...doc.querySelectorAll('dialog')].filter((d) => d.matches(':modal')).pop();
        (modal ?? doc.body).prepend(probe);
        window.__sunshineTab = { probe, before: doc.activeElement, seen: new Set() };
        probe.focus({ preventScroll: true });
      })()`);
      const path: string[] = [];
      let reached = false;
      try {
        let outside = 0;
        for (let i = 0; i < TAB_LIMIT && !reached; i++) {
          await page.keyboard.press('Tab');
          const step = await element.evaluate(
            new Function(
              'element',
              `const a = ${library};
               const state = window.__sunshineTab;
               const at = a.active(element.ownerDocument);
               const where = at === null || at === element.ownerDocument.body ? null : at;
               const seen = where !== null && state.seen.has(where);
               if (where !== null) state.seen.add(where);
               return { hit: where !== null && (where === element || element.contains(where)), seen, at: a.describe(where) };`,
            ) as (element: Element) => { hit: boolean; seen: boolean; at: string },
          );
          if (step.hit) reached = true;
          else if (step.seen) break;
          else if (step.at === 'nothing') {
            if (++outside >= 2) break;
          } else {
            outside = 0;
            path.push(step.at);
          }
        }
      } finally {
        await page
          .evaluate(`(() => {
            const state = window.__sunshineTab;
            if (!state) return;
            state.probe.remove();
            if (state.before && state.before !== document.body && state.before.isConnected) state.before.focus({ preventScroll: true });
            else document.activeElement?.blur?.();
            delete window.__sunshineTab;
          })()`)
          .catch(() => {});
        await element.dispose().catch(() => {});
      }
      if (reached) return null;
      return path.length === 0
        ? 'Tab reaches no element of the page'
        : `Tab goes through ${path.slice(0, 40).join(', ')}${path.length > 40 ? `, … (${path.length} elements)` : ''} and then back to the start`;
    },

    async strayControls(targets) {
      const specs = targets.map((t) => (t.kind === 'id' ? { id: t.id } : { text: t.text }));
      const session = world.cdp.session('reading the listeners of the elements (step 120)');
      const expression = `(() => {
        const dom = (${domLibrary.toString()})();
        const a = (${a11yLibrary.toString()})();
        const specs = ${JSON.stringify(specs)};
        const found = specs.map((spec) => dom.find(document, spec));
        const twice = specs.findIndex((spec, i) => found[i].filter((e) => dom.shown(e)).length > 1);
        if (twice >= 0) return { twice };
        const listeners = (element) => Object.keys(getEventListeners(element));
        return { strays: a.strays(found, listeners, dom.shown) };
      })()`;
      const result = (await session.send('Runtime.evaluate', {
        expression,
        includeCommandLineAPI: true,
        returnByValue: true,
      })) as { result: { value?: { twice?: number; strays?: string[] } }; exceptionDetails?: { text: string } };
      if (result.exceptionDetails) throw new Error(`the controls could not be read: ${result.exceptionDetails.text}`);
      const value = result.result.value ?? {};
      if (value.twice !== undefined) {
        const t = targets[value.twice] as Target;
        throw new Error(
          `${t.kind === 'id' ? `#${t.id}` : t.text} is on the screen more than once: a target is unique (3.2)`,
        );
      }
      return value.strays ?? [];
    },

    async contextMade(context) {
      // The announcements: each change of the text of a live region, with its politeness, as
      // `polite: <text>`; a region that is hidden from assistive technology says nothing.
      await context.addInitScript({ content: LIVE_RECORDER });
    },
  };
}

/** The init script that records what the live regions of a page say (`A11y.announcements`). */
const LIVE_RECORDER = `(() => {
  if (window.__sunshineLive) return;
  const record = { said: [], last: new Map() };
  window.__sunshineLive = record;
  const politeness = (element) => {
    for (let at = element; at; at = at.parentElement) {
      const live = (at.getAttribute('aria-live') || '').trim().toLowerCase();
      if (live === 'polite' || live === 'assertive' || live === 'off') return live;
      const role = (at.getAttribute('role') || '').trim().split(/\\s+/)[0];
      if (role === 'status' || role === 'log') return 'polite';
      if (role === 'alert') return 'assertive';
    }
    return null;
  };
  const look = () => {
    for (const region of document.querySelectorAll('[aria-live], [role~="status"], [role~="log"], [role~="alert"]')) {
      const how = politeness(region);
      if (how === null || how === 'off' || region.closest('[aria-hidden="true"]')) continue;
      const text = (region.textContent || '').replace(/\\s+/g, ' ').trim();
      if (record.last.get(region) === text) continue;
      record.last.set(region, text);
      if (text !== '') record.said.push(how + ': ' + text);
    }
  };
  new MutationObserver(look).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
})();`;
