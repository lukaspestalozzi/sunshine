// The stand-in for `navigator.permissions` (D5.5, openspec/STEPS.md 4.4). The init script calls the
// function in the page before the page's scripts run; the function is sent as its source, so it
// uses nothing from outside its own body and imports nothing. Package 07.
//
// Only the permission `geolocation` is simulated: its state is the world's location access as the
// page can query it (`prompt` while not decided, also after a refusal that the browser does not
// remember; `granted`; `denied` for a refusal that it remembers, SITE-5). A query for any other
// permission goes to the browser's own interface. Each status that a query gave gets the `change`
// event when the state changes, as a browser's does.

import type { PageWorld } from './seed.ts';

export type PermissionValue = 'prompt' | 'granted' | 'denied';

/** The stand-in's state at a page load, as the harness's part gives it (`WorldPart.pageState`). */
export interface PermissionsState {
  /** The state of the geolocation permission that the page can query (4.4). */
  readonly geolocation: PermissionValue;
}

/** What the stand-in puts into `window.__sunshineWorld.permissions`, for the harness and for the geolocation
 *  stand-in to drive it after the load. */
export interface PermissionsDriver {
  /** Changes the state and fires the `change` event of every status the page holds; nothing when unchanged. */
  set(state: PermissionValue): void;
  /** The state now. */
  state(): PermissionValue;
}

export function installPermissions(world: PageWorld, state: PermissionsState): void {
  let current: PermissionValue = state.geolocation;
  const statuses: EventTarget[] = [];
  const native = navigator.permissions;

  const makeStatus = (): EventTarget => {
    const status = new EventTarget();
    if (typeof PermissionStatus === 'function') Object.setPrototypeOf(status, PermissionStatus.prototype);
    Object.defineProperties(status, {
      name: { value: 'geolocation', enumerable: true },
      state: { get: () => current, enumerable: true },
      onchange: { value: null, writable: true, enumerable: true },
    });
    status.addEventListener('change', (event) => {
      const handler = (status as unknown as { onchange: unknown }).onchange;
      if (typeof handler === 'function') handler.call(status, event);
    });
    statuses.push(status);
    return status;
  };

  const query = (descriptor: { name?: unknown }): Promise<unknown> => {
    if (descriptor === null || typeof descriptor !== 'object' || typeof descriptor.name !== 'string') {
      return Promise.reject(new TypeError('navigator.permissions.query: a descriptor with a name is required'));
    }
    if (descriptor.name === 'geolocation') return Promise.resolve(makeStatus());
    if (native && typeof native.query === 'function') {
      return native.query(descriptor as PermissionDescriptor);
    }
    return Promise.reject(new TypeError(`navigator.permissions.query: ${descriptor.name} is not supported`));
  };

  const permissions = Object.create(typeof Permissions === 'function' ? Permissions.prototype : Object.prototype);
  Object.defineProperty(permissions, 'query', { value: query, writable: true, configurable: true });
  Object.defineProperty(navigator, 'permissions', { value: permissions, configurable: true, enumerable: true });

  const driver: PermissionsDriver = {
    set(next) {
      if (next === current) return;
      current = next;
      for (const status of statuses) status.dispatchEvent(new Event('change'));
    },
    state: () => current,
  };
  world.permissions = driver;
}
