// Location and its permission (openspec/STEPS.md 4.4, D5.5): the stand-ins of
// `page/geolocation.ts` and `page/permissions.ts` and what the harness tells them. Package 07.
//
// The world keeps the device's side here, across the scenario's page loads: the location switch,
// the last known position, the heading, and the access that the browser remembers for the site
// (SITE-5: a refusal that it remembers, an access granted in an earlier visit). Every page load
// gets them in the text of its init script (`page/index.ts`); while the app runs, a change goes to
// its stand-ins at once. The prompt belongs to the page: it opens at the page's first request while access is
// not decided, and a new page load has none.

import type { LatLon } from '../../src/core/types.ts';
import type { DeviceFix, GeolocationDriver, PositionRequest, PromptAnswer } from './page/geolocation.ts';
import type { StandInStates } from './page/index.ts';
import type { PermissionValue } from './page/permissions.ts';
import type { World, WorldPart } from './world.ts';

export type { DeviceFix, PositionRequest, PromptAnswer };

/** `{access}` of openspec/STEPS.md 3.3, as the web has it. */
export type Access = 'not decided' | 'precise' | 'approximate' | 'refused' | 'refused for good';

/** The permission state that a page can query for an access (SITE-5): precise and approximate are the same;
 *  a refusal that the browser does not remember leaves the state `prompt`, so the browser asks again. */
export function permissionOf(access: Access): PermissionValue {
  if (access === 'precise' || access === 'approximate') return 'granted';
  if (access === 'refused for good') return 'denied';
  return 'prompt';
}

export interface Location extends WorldPart {
  /** Step 27: the device finds a position at S, with that accuracy in metres. */
  report(position: LatLon, accuracyM: number): Promise<void>;
  /** Step 28: the device's last known position, found at an instant of S. Before the launch. */
  setLastKnown(position: LatLon, accuracyM: number, at: number): void;
  /** Step 25: location is switched on or off on the device. */
  setSwitchedOn(on: boolean): Promise<void>;
  /** Step 26: the app's location access, changed outside the app. */
  setAccess(access: Access): Promise<void>;
  /** Step 29: the user's answer to the open prompt; throws when none is open. */
  answerPrompt(answer: PromptAnswer): Promise<void>;
  /** Step 31: true while the permission prompt is open; false while the app is not running. */
  promptOpen(): Promise<boolean>;
  /** Step 203: the compass heading in degrees from north, clockwise, from now on. */
  setHeading(degrees: number): Promise<void>;
  /** Steps 32 and 205: the page's requests for positions that have not ended; none while the app is not
   *  running. */
  requests(): Promise<PositionRequest[]>;
  /** Step 42: the site's data is cleared, so the access that the browser remembers is forgotten. */
  forgetAccess(): void;
  /** The access that the browser remembers now, as the page can query it. */
  readonly permission: PermissionValue;
}

type DriverCall =
  | { readonly op: 'report'; readonly fix: DeviceFix }
  | { readonly op: 'switch'; readonly on: boolean }
  | { readonly op: 'heading'; readonly degrees: number }
  | { readonly op: 'access'; readonly state: PermissionValue }
  | { readonly op: 'answer'; readonly answer: PromptAnswer }
  | { readonly op: 'prompt' }
  | { readonly op: 'requests' };

export function createLocation(world: World): Location {
  let switchedOn = true;
  let lastKnown: DeviceFix | null = null;
  let heading: number | null = null;
  let permission: PermissionValue = 'prompt';

  /** One call of the page's geolocation driver; it runs in the page. */
  const drive = <T>(call: DriverCall): Promise<T> =>
    world.page.evaluate((c) => {
      const geo = (window.__sunshineWorld as { geolocation?: GeolocationDriver } | undefined)?.geolocation;
      if (geo === undefined) throw new Error('the page has no geolocation stand-in (window.__sunshineWorld)');
      switch (c.op) {
        case 'report':
          return geo.report(c.fix);
        case 'switch':
          return geo.setSwitchedOn(c.on);
        case 'heading':
          return geo.setHeading(c.degrees);
        case 'access':
          return geo.access(c.state);
        case 'answer':
          return geo.answer(c.answer);
        case 'prompt':
          return geo.promptOpen();
        case 'requests':
          return geo.requests();
        default:
          throw new Error(`the geolocation stand-in has no call ${JSON.stringify(c)}`);
      }
    }, call) as Promise<T>;

  return {
    get permission() {
      return permission;
    },
    async report(position, accuracyM) {
      const fix: DeviceFix = { lat: position.lat, lon: position.lon, accuracyM, at: world.clock.now() };
      // A device whose location is switched off finds no position.
      if (switchedOn) lastKnown = fix;
      if (world.running) await drive({ op: 'report', fix });
    },
    setLastKnown(position, accuracyM, at) {
      if (world.running) throw new Error("the device's last known position is set before the launch (step 28)");
      lastKnown = { lat: position.lat, lon: position.lon, accuracyM, at };
    },
    async setSwitchedOn(on) {
      switchedOn = on;
      if (world.running) await drive({ op: 'switch', on });
    },
    async setAccess(access) {
      permission = permissionOf(access);
      if (world.running) await drive({ op: 'access', state: permission });
    },
    async answerPrompt(answer) {
      const answered = world.running && (await drive<boolean>({ op: 'answer', answer }));
      if (!answered) throw new Error('no location permission dialog is open: the app has not asked for a position');
      if (answer !== 'dismissed') permission = answer;
    },
    async promptOpen() {
      return world.running ? drive<boolean>({ op: 'prompt' }) : false;
    },
    async setHeading(degrees) {
      heading = degrees;
      if (world.running) await drive({ op: 'heading', degrees });
    },
    async requests() {
      return world.running ? drive<PositionRequest[]>({ op: 'requests' }) : [];
    },
    forgetAccess() {
      permission = 'prompt';
    },
    pageState(): Partial<StandInStates> {
      return {
        geolocation: { switchedOn, lastKnown, heading, now: world.clock.now() },
        permissions: { geolocation: permission },
      };
    },
  };
}
