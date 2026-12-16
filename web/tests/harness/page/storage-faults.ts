// The stand-in for storage that is refused, unreadable or whose removal fails (D5.5,
// openspec/STEPS.md 4.5, steps 34, 40 and 41). The init script calls the function in the page
// before the page's scripts run; the function is sent as its source, so it uses nothing from
// outside its own body and imports nothing. Package 07.
//
// - Refused (step 40, as in private browsing where a browser refuses storage): reading
//   `window.localStorage` throws a `SecurityError`, and `indexedDB.open` and
//   `indexedDB.deleteDatabase` fail: their request gets an `error` event with an
//   `InvalidStateError`, as a browser's does where IndexedDB is not available.
// - Unreadable (step 34): `localStorage.getItem` and `localStorage.key` throw an `UnknownError`;
//   writing still works. The stored settings exist but cannot be read as a whole (STATE-4).
// - Removing fails (step 41): the next removal of stored data fails, once: the transaction of the
//   next `IDBObjectStore.clear` or `delete` aborts when that request has succeeded, so that nothing
//   of the transaction is removed; or the next `indexedDB.deleteDatabase` fails. The stand-in then
//   tells the harness through the binding `__sunshineRemovalFailed`, so that a later page load
//   does not fail again.

import type { PageWorld } from './seed.ts';

/** The stand-in's state at a page load, as the harness's part gives it (`WorldPart.pageState`). */
export interface StorageFaultsState {
  /** Step 40: reading `localStorage` throws and `indexedDB.open` fails. */
  readonly refused: boolean;
  /** Step 41: the next removal of stored data fails. */
  readonly removingFails: boolean;
  /** Step 34: reading `localStorage` entries throws. Absent: false. */
  readonly unreadable?: boolean;
}

/** What the stand-in puts into `window.__sunshineWorld.storageFaults`, for the harness to drive it after the load. */
export interface StorageFaultsDriver {
  setRemovingFails(fails: boolean): void;
  setRefused(refused: boolean): void;
}

/** The binding through which the page tells the harness that a removal has failed as step 41 asked. */
export const REMOVAL_FAILED_BINDING = '__sunshineRemovalFailed';

export function installStorageFaults(world: PageWorld, state: StorageFaultsState): void {
  let refused = state.refused;
  let removingFails = state.removingFails;
  const unreadable = state.unreadable === true;

  const told = (): void => {
    const binding = (window as unknown as Record<string, unknown>).__sunshineRemovalFailed;
    if (typeof binding === 'function') Promise.resolve(binding()).catch(() => {});
  };

  // localStorage.
  const descriptor =
    Object.getOwnPropertyDescriptor(window, 'localStorage') ??
    Object.getOwnPropertyDescriptor(Window.prototype, 'localStorage');
  const realStorage = (): Storage => (descriptor?.get ? descriptor.get.call(window) : descriptor?.value) as Storage;
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    enumerable: true,
    get() {
      if (refused) throw new DOMException('The browser refuses storage for this site.', 'SecurityError');
      return realStorage();
    },
  });
  if (unreadable && typeof Storage === 'function') {
    const local = realStorage();
    for (const name of ['getItem', 'key'] as const) {
      const original = Storage.prototype[name] as (this: Storage, arg: never) => unknown;
      Object.defineProperty(Storage.prototype, name, {
        configurable: true,
        writable: true,
        value: function (this: Storage, arg: never): unknown {
          if (this === local) throw new DOMException('The stored data cannot be read.', 'UnknownError');
          return original.call(this, arg);
        },
      });
    }
  }

  /** A request of IDBFactory that fails: an `error` event in a microtask, as a browser's would come. */
  const failingRequest = (name: string, message: string): IDBOpenDBRequest => {
    const request = new EventTarget();
    if (typeof IDBOpenDBRequest === 'function') Object.setPrototypeOf(request, IDBOpenDBRequest.prototype);
    const error = new DOMException(message, name);
    for (const field of ['onsuccess', 'onerror', 'onupgradeneeded', 'onblocked']) {
      Object.defineProperty(request, field, { value: null, writable: true, enumerable: true });
    }
    Object.defineProperties(request, {
      error: { value: error, enumerable: true },
      readyState: { value: 'done', enumerable: true },
      source: { value: null, enumerable: true },
      transaction: { value: null, enumerable: true },
      result: {
        enumerable: true,
        get() {
          throw new DOMException('The request has failed.', 'InvalidStateError');
        },
      },
    });
    queueMicrotask(() => {
      const event = new Event('error', { cancelable: true });
      request.dispatchEvent(event);
      const handler = (request as unknown as { onerror: unknown }).onerror;
      if (typeof handler === 'function') handler.call(request, event);
    });
    return request as IDBOpenDBRequest;
  };

  if (typeof IDBFactory === 'function') {
    const open = IDBFactory.prototype.open;
    const deleteDatabase = IDBFactory.prototype.deleteDatabase;
    Object.defineProperty(IDBFactory.prototype, 'open', {
      configurable: true,
      writable: true,
      value: function (this: IDBFactory, name: string, version?: number): IDBOpenDBRequest {
        if (refused) return failingRequest('InvalidStateError', 'The browser refuses storage for this site.');
        return version === undefined ? open.call(this, name) : open.call(this, name, version);
      },
    });
    Object.defineProperty(IDBFactory.prototype, 'deleteDatabase', {
      configurable: true,
      writable: true,
      value: function (this: IDBFactory, name: string): IDBOpenDBRequest {
        if (refused) return failingRequest('InvalidStateError', 'The browser refuses storage for this site.');
        if (removingFails) {
          removingFails = false;
          told();
          return failingRequest('UnknownError', 'The stored data could not be removed.');
        }
        return deleteDatabase.call(this, name);
      },
    });
  }

  if (typeof IDBObjectStore === 'function') {
    for (const name of ['clear', 'delete'] as const) {
      const original = IDBObjectStore.prototype[name] as (this: IDBObjectStore, ...args: unknown[]) => IDBRequest;
      Object.defineProperty(IDBObjectStore.prototype, name, {
        configurable: true,
        writable: true,
        value: function (this: IDBObjectStore, ...args: unknown[]): IDBRequest {
          const request = original.apply(this, args);
          if (removingFails) {
            removingFails = false;
            told();
            const transaction = this.transaction;
            request.addEventListener('success', () => {
              try {
                transaction.abort();
              } catch {
                // The transaction has ended already.
              }
            });
          }
          return request;
        },
      });
    }
  }

  const driver: StorageFaultsDriver = {
    setRemovingFails(fails) {
      removingFails = fails;
    },
    setRefused(next) {
      refused = next;
    },
  };
  world.storageFaults = driver;
}
