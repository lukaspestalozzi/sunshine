// The stub page of the self-test (D6.2): one element for every web test id, the real platform
// and the real hook, and no behaviour. The stage scripts of the self-test put it into a state
// through `window.__stub`; it stays a stub for good.

import { createPlatform } from '../../src/platform/index.ts';
import type { Platform } from '../../src/platform/types.ts';
import { type HookSources, installHook } from '../../src/testhook/install.ts';
import { instanceOf, kindOf } from './kinds.ts';

/** The web test ids of the vocabulary, put in by the build (vite.stub.config.ts). */
declare const __STUB_TEST_IDS__: readonly string[];

export interface StubElementOptions {
  /** The HTML element; default as the stub's table of kinds gives it for the id. */
  tag?: string;
  attrs?: Record<string, string>;
  text?: string;
  /** The test id of the element that holds it; default the page. */
  parent?: string;
}

export interface Stub {
  /** The page's platform: a stage script starts requests, timers, frames and busy work through it. */
  readonly platform: Platform;
  /** The test ids of the vocabulary as listed, with `<n>` and `<option>`. */
  readonly ids: readonly string[];
  /** Gives the hook its sources: a camera, frames, computations, positions, the setters, the works. */
  provide(sources: Partial<HookSources>): void;
  /** The element that carries the test id, or null. */
  el(id: string): HTMLElement | null;
  /** Adds an element with the test id, in place of the one that carries it now. */
  add(id: string, options?: StubElementOptions): HTMLElement;
  remove(id: string): void;
  text(id: string, text: string): void;
  /** Sets an attribute, or removes it with null. */
  attr(id: string, name: string, value: string | null): void;
  /** Sets inline styles, as CSS text. */
  style(id: string, css: string): void;
  show(id: string, shown: boolean): void;
  /** Puts every element back as the page loaded it. */
  reset(): void;
}

declare global {
  interface Window {
    __stub?: Stub;
  }
}

const platform = createPlatform();
const hook = installHook(platform);
const root = document.getElementById('stub') as HTMLElement;

const find = (id: string): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-testid="${CSS.escape(id)}"]`);
const need = (id: string): HTMLElement => {
  const element = find(id);
  if (!element) throw new Error(`the stub has no element with the test id ${id}`);
  return element;
};

function add(id: string, options: StubElementOptions = {}): HTMLElement {
  const kind = kindOf(id);
  const parent = options.parent === undefined ? root : need(options.parent);
  find(id)?.remove();
  const element = document.createElement(options.tag ?? kind.tag);
  element.setAttribute('data-testid', id);
  const attrs = options.tag === undefined ? { ...kind.attrs, ...options.attrs } : (options.attrs ?? {});
  for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, value);
  if (options.text !== undefined) element.textContent = options.text;
  parent.append(element);
  return element;
}

function reset(): void {
  root.replaceChildren();
  for (const id of __STUB_TEST_IDS__) add(instanceOf(id));
}

reset();

window.__stub = {
  platform,
  ids: __STUB_TEST_IDS__,
  provide(sources): void {
    hook?.provide(sources);
  },
  el: find,
  add,
  remove(id): void {
    find(id)?.remove();
  },
  text(id, text): void {
    need(id).textContent = text;
  },
  attr(id, name, value): void {
    if (value === null) need(id).removeAttribute(name);
    else need(id).setAttribute(name, value);
  },
  style(id, css): void {
    need(id).style.cssText = css;
  },
  show(id, shown): void {
    need(id).hidden = !shown;
  },
  reset,
};
