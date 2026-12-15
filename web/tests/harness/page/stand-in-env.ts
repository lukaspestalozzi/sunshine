// For the unit tests of the stand-ins: runs a stand-in's source, as the init script sends it, in a new V8
// context whose `window`, `document` and `navigator` are small fakes with the parts that the stand-ins use. So
// a test also shows that the function uses nothing from outside its own body.

import vm from 'node:vm';

export interface FakePage {
  readonly window: EventTarget & Record<string, unknown>;
  readonly document: EventTarget & Record<string, unknown>;
  readonly navigator: Record<string, unknown>;
  /** What the stand-ins put into `window.__sunshineWorld`. */
  readonly world: Record<string, unknown>;
  /** Runs code in the page's context. */
  run<T>(code: string): T;
}

/** A page with a native `navigator.wakeLock` on its navigator's prototype, as Chromium has, and the
 *  `WakeLock` globals. */
export function fakePage(): FakePage {
  const context = vm.createContext({
    EventTarget,
    Event,
    DOMException,
    TypeError,
    Promise,
    Object,
    Reflect,
    Set,
    performance,
  });
  vm.runInContext(
    `
    class Navigator {}
    Object.defineProperty(Navigator.prototype, 'wakeLock', { configurable: true, get: () => ({ native: true }) });
    var navigator = new Navigator();
    var window = new EventTarget();
    window.WakeLock = class WakeLock {};
    window.WakeLockSentinel = class WakeLockSentinel {};
    var document = new EventTarget();
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    var __sunshineWorld = {};
    `,
    context,
  );
  const get = <T>(name: string): T => vm.runInContext(name, context) as T;
  return {
    window: get('window'),
    document: get('document'),
    navigator: get('navigator'),
    world: get('__sunshineWorld'),
    run: <T>(code: string): T => vm.runInContext(code, context) as T,
  };
}

/** Installs a stand-in in the page as the init script does: by its source, with the state as JSON. */
export function install(page: FakePage, fn: (world: never, state: never) => void, state: unknown): void {
  page.run(`(${fn.toString()})(__sunshineWorld, ${JSON.stringify(state)})`);
}
