// Parts shared by the pages (UI-26, UI-27, UI-38): the page frame with its top bar, section headings,
// entries, switches and sliders.

import { icon } from '../icons';

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', testid = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (testid) e.dataset.testid = testid;
  return e;
}

export interface PageFrame {
  root: HTMLDivElement;
  content: HTMLDivElement;
  inner: HTMLDivElement;
  back: HTMLButtonElement;
}

/** A page filling the window with its 64 pt top bar: the back arrow and the title (UI-26). */
export function pageFrame(pageId: string, backId: string, titleId: string, title: string, onBack: () => void): PageFrame {
  const root = el('div', 'page', pageId);
  root.setAttribute('role', 'main');
  const bar = el('div', 'top-bar');
  bar.style.paddingLeft = 'calc(4px + env(safe-area-inset-left, 0px))';
  bar.style.paddingRight = 'calc(4px + env(safe-area-inset-right, 0px))';
  bar.style.paddingTop = 'env(safe-area-inset-top, 0px)';
  const back = el('button', 'back-button pressable', backId);
  back.append(icon('arrow_back'));
  back.setAttribute('aria-label', 'Back');
  back.addEventListener('click', onBack);
  const h = el('h1', 'page-title t-title', titleId);
  h.textContent = title;
  bar.append(back, h);
  const content = el('div', 'page-content');
  const inner = el('div', 'page-inner');
  inner.style.paddingLeft = 'calc(16px + env(safe-area-inset-left, 0px))';
  inner.style.paddingRight = 'calc(16px + env(safe-area-inset-right, 0px))';
  inner.style.paddingBottom = 'calc(16px + env(safe-area-inset-bottom, 0px))';
  content.append(inner);
  root.append(bar, content);
  return { root, content, inner, back };
}

export function heading(text: string, testid: string): HTMLHeadingElement {
  const h = el('h2', 'section-heading t-heading', testid);
  h.textContent = text;
  return h;
}

/** A choice entry (UI-27): the label over the current value; a tap opens the choice dialog. */
export function choiceEntry(label: string, testid: string, onTap: () => void): { root: HTMLButtonElement; value: HTMLSpanElement } {
  const b = el('button', 'entry pressable', testid);
  const l = el('span', 't-body');
  l.textContent = label;
  const v = el('span', 't-secondary c-slate');
  b.append(l, v);
  b.setAttribute('aria-haspopup', 'dialog');
  b.addEventListener('click', onTap);
  return { root: b, value: v };
}

/** A switch entry (UI-27, SET-4): a tap anywhere on the row toggles the switch. */
export function switchEntry(label: string, testid: string, onToggle: () => void): HTMLButtonElement {
  const b = el('button', 'entry row pressable', testid);
  b.setAttribute('role', 'switch');
  const l = el('span', 't-body');
  l.textContent = label;
  const s = el('span', 'switch');
  s.setAttribute('aria-hidden', 'true');
  b.append(l, s);
  b.addEventListener('click', onToggle);
  return b;
}

export function setSwitch(b: HTMLButtonElement, on: boolean): void {
  b.setAttribute('aria-checked', String(on));
}

/** A link entry (UI-27): the label with `chevron_right` at its right end. */
export function linkEntry(label: string, testid: string, onTap: () => void): HTMLButtonElement {
  const b = el('button', 'entry link pressable', testid);
  const l = el('span', 't-body');
  l.textContent = label;
  b.append(l, icon('chevron_right'));
  b.addEventListener('click', onTap);
  return b;
}

export function note(text: string, testid: string): HTMLParagraphElement {
  const p = el('p', 'note t-secondary c-slate', testid);
  p.textContent = text;
  return p;
}

export interface SliderEntry {
  root: HTMLDivElement;
  input: HTMLInputElement;
  value: HTMLSpanElement;
  set(index: number): void;
}

/**
 * A slider entry (UI-27, UI-38): the label and the value text over a full-width slider with one stop
 * per value. `onInput` follows the drag; `onCommit` runs when the user lets go.
 */
export function sliderEntry(
  label: string,
  testid: string,
  valueTestid: string,
  texts: string[],
  onInput: (index: number) => void,
  onCommit: (index: number) => void,
  idOnEntry = true,
): SliderEntry {
  // The test id names the whole entry (label, value and slider), or with `idOnEntry` false the
  // slider alone, which then carries the role `slider` (SET-9, UI-29).
  const root = el('div', 'slider-entry', idOnEntry ? testid : '');
  const row = el('div', 'row');
  const l = el('span', 't-body');
  l.textContent = label;
  const v = el('span', 't-secondary c-slate', valueTestid);
  row.append(l, v);
  const input = el('input', 'range', idOnEntry ? '' : testid);
  input.type = 'range';
  input.min = '0';
  input.max = String(texts.length - 1);
  input.step = '1';
  input.setAttribute('aria-label', label);
  const sync = () => {
    const i = Number(input.value);
    v.textContent = texts[i];
    input.setAttribute('aria-valuetext', texts[i]);
    input.style.setProperty('--fill', `${(i / Math.max(1, texts.length - 1)) * 100}%`);
  };
  input.addEventListener('input', () => {
    sync();
    onInput(Number(input.value));
  });
  input.addEventListener('change', () => {
    sync();
    onCommit(Number(input.value));
  });
  // While a finger or the pointer holds the slider, a redraw of the page keeps the value under it:
  // the stored value changes only when the slider is let go (SET-9).
  let held = false;
  input.addEventListener('pointerdown', () => {
    held = true;
  });
  const release = () => {
    held = false;
  };
  input.addEventListener('pointerup', release);
  input.addEventListener('pointercancel', release);
  input.addEventListener('lostpointercapture', release);
  root.append(row, input);
  return {
    root,
    input,
    value: v,
    set(i: number) {
      if (held) return;
      input.value = String(i);
      sync();
    },
  };
}
