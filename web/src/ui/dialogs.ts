// Dialogs (UI-28, UI-38, TIME-5, TIME-7, SET-3): a modal surface over the screen with a scrim. A tap
// outside, `Cancel` and Escape (WEB-11) close it without a change. The date dialog offers the dates
// from 1900-01-01 to 2100-12-31 and the clock dialog 24-hour times, each in a native input that
// the user (and the tests) can set; `OK` confirms.

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', testid = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (testid) e.dataset.testid = testid;
  return e;
}

export interface OpenDialog {
  /** Closes the dialog as `Cancel` does. */
  cancel(): void;
  /** Closes it as `Cancel` does when the browser went back already. */
  closeWithoutHistory(): void;
  readonly el: HTMLElement;
}

let current: OpenDialog | null = null;
/** History entries of dialogs closed by the app whose `popstate` is still to come. */
let ignorePops = 0;

export function openDialog(): OpenDialog | null {
  return current;
}

/**
 * The browser's back closes an open dialog as `Cancel` does (UI-2, WEB-9): each dialog adds a
 * history entry. Returns true when the `popstate` was the dialog's (handled here).
 */
export function dialogPopState(): boolean {
  if (ignorePops > 0) {
    ignorePops--;
    return true;
  }
  if (current) {
    const d = current;
    current = null;
    d.closeWithoutHistory();
    return true;
  }
  return false;
}

function frame(root: HTMLElement, testid: string, title: string | null, onCancel: () => void): { scrim: HTMLDivElement; box: HTMLDivElement; close: () => void } {
  current?.cancel();
  const scrim = el('div', 'scrim');
  const box = el('div', 'dialog', testid);
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  if (title) {
    const h = el('h2', 'dialog-title t-heading');
    h.textContent = title;
    h.id = `${testid}-title`;
    box.setAttribute('aria-labelledby', h.id);
    box.append(h);
  }
  scrim.append(box);
  const prevFocus = document.activeElement as HTMLElement | null;
  history.pushState({ sunshineDialog: testid }, '');
  let closed = false;
  const remove = () => {
    if (closed) return false;
    closed = true;
    scrim.remove();
    if (current?.el === box) current = null;
    prevFocus?.focus?.({ preventScroll: true });
    return true;
  };
  const close = () => {
    if (!remove()) return;
    ignorePops++;
    history.back();
  };
  scrim.addEventListener('click', (e) => {
    if (e.target === scrim) {
      close();
      onCancel();
    }
  });
  root.append(scrim);
  current = {
    el: box,
    cancel: () => {
      close();
      onCancel();
    },
    closeWithoutHistory: () => {
      if (remove()) onCancel();
    },
  };
  return { scrim, box, close };
}

function textButton(label: string, testid: string): HTMLButtonElement {
  const b = el('button', 'text-button t-label pressable', testid);
  b.textContent = label;
  return b;
}

/** The choice dialog of a Settings choice entry (SET-3, UI-28). */
export function choiceDialog(root: HTMLElement, title: string, options: string[], selected: string, onPick: (o: string) => void): void {
  const { box, close } = frame(root, 'choice-dialog', title, () => {});
  const group = el('div');
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', title);
  let first: HTMLElement | null = null;
  for (const o of options) {
    const row = el('button', 'radio-row t-body pressable', `choice-option-${kebab(o)}`);
    row.setAttribute('role', 'radio');
    row.setAttribute('aria-checked', String(o === selected));
    const r = el('span', 'radio');
    const t = el('span');
    t.textContent = o;
    row.append(r, t);
    row.addEventListener('click', () => {
      close();
      onPick(o);
    });
    group.append(row);
    if (o === selected || !first) first = row;
  }
  const actions = el('div', 'dialog-actions');
  const cancel = textButton('Cancel', 'choice-dialog-cancel');
  cancel.addEventListener('click', () => current?.cancel());
  actions.append(cancel);
  box.append(group, actions);
  first?.focus({ preventScroll: true });
}

/** `choice-option-<option text in kebab case>` (UI-49). */
export function kebab(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** The date dialog (TIME-5): a date from 1900-01-01 to 2100-12-31; `OK` only while one is selected. */
export function dateDialog(root: HTMLElement, value: string, onOk: (date: string) => void): void {
  const { box, close } = frame(root, 'date-dialog', 'Date', () => {});
  const input = el('input', 'dialog-input t-body');
  input.type = 'date';
  input.min = '1900-01-01';
  input.max = '2100-12-31';
  input.value = value;
  input.setAttribute('aria-label', 'Date');
  const actions = el('div', 'dialog-actions');
  const cancel = textButton('Cancel', 'date-dialog-cancel');
  const ok = textButton('OK', 'date-dialog-ok');
  const valid = () => /^\d{4}-\d{2}-\d{2}$/.test(input.value) && input.value >= '1900-01-01' && input.value <= '2100-12-31';
  const sync = () => {
    ok.disabled = !valid();
  };
  input.addEventListener('input', sync);
  input.addEventListener('change', sync);
  sync();
  cancel.addEventListener('click', () => current?.cancel());
  ok.addEventListener('click', () => {
    if (!valid()) return;
    const v = input.value;
    close();
    onOk(v);
  });
  actions.append(cancel, ok);
  box.append(wrapInput(input), actions);
  input.focus({ preventScroll: true });
}

/** The clock dialog (TIME-7): a 24-hour time; `OK` sets it. */
export function clockDialog(root: HTMLElement, value: string, onOk: (hhmm: string) => void): void {
  const { box, close } = frame(root, 'time-dialog', 'Time', () => {});
  const input = el('input', 'dialog-input t-body');
  input.type = 'time';
  input.step = '60';
  input.value = value;
  input.lang = 'en-GB';
  input.setAttribute('aria-label', 'Time');
  const actions = el('div', 'dialog-actions');
  const cancel = textButton('Cancel', 'time-dialog-cancel');
  const ok = textButton('OK', 'time-dialog-ok');
  const valid = () => /^\d{2}:\d{2}/.test(input.value);
  const sync = () => {
    ok.disabled = !valid();
  };
  input.addEventListener('input', sync);
  input.addEventListener('change', sync);
  sync();
  cancel.addEventListener('click', () => current?.cancel());
  ok.addEventListener('click', () => {
    if (!valid()) return;
    const v = input.value.slice(0, 5);
    close();
    onOk(v);
  });
  actions.append(cancel, ok);
  box.append(wrapInput(input), actions);
  input.focus({ preventScroll: true });
}

function wrapInput(input: HTMLInputElement): HTMLElement {
  const w = el('div', 'dialog-field');
  w.append(input);
  return w;
}
