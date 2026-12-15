// The device (openspec/STEPS.md 4.1 and 6.6, D5.5): its time zone, its window, its input and its
// settings. Package 02 wrote what a launch needs: the default zone and the pointer of a tap.
// Package 08 owns the file and writes the rest.

import type { BrowserContextOptions, Page } from '@playwright/test';
import { DEFAULT_ZONE } from './seed.ts';
import { unwritten } from './unwritten.ts';
import type { World, WorldPart } from './world.ts';

export interface Device extends WorldPart {
  /** The device's time zone now (step 2); `Europe/Zurich` by default (4.1). */
  readonly zone: string;
  /** The zone that the running app is in: the device's zone when the app last started or returned to the
   *  front (step 2); null while the app has not started. */
  readonly appZone: string | null;
  /** What a tap is made with: a touch, or the mouse after step 47. */
  readonly pointer: 'touch' | 'mouse';
  /** For the world: the app has started, so it takes the device's zone. */
  appStarted(): void;
  /** Step 2: before the first launch, the zone the app starts in; later, the device's zone changes now. */
  setZone(zone: string): Promise<void>;
  /** Step 47: pointer steps use the mouse; before the first page of the scenario only. */
  useMouse(): void;
  /** Steps 44 and 45: the window in pt. */
  setWindow(width: number, height: number): Promise<void>;
  /** Step 46: the text size of the browser, in percent. */
  setTextSize(percent: number): Promise<void>;
}

export function createDevice(world: World): Device {
  let zone = DEFAULT_ZONE;
  let appZone: string | null = null;
  let pointer: 'touch' | 'mouse' = 'touch';
  const later = (what: string) => unwritten(`device (${what})`, '08');
  return {
    get zone() {
      return zone;
    },
    get appZone() {
      return appZone;
    },
    get pointer() {
      return pointer;
    },
    appStarted() {
      appZone = zone;
    },
    async setZone(next) {
      if (world.hasContext) later('a change of the time zone after the first page')();
      zone = next;
    },
    useMouse() {
      if (world.hasContext) throw new Error('the mouse and keyboard are chosen before the first launch (step 47)');
      pointer = 'mouse';
    },
    setWindow: later('the window'),
    setTextSize: later('the text size'),
    contextOptions(): BrowserContextOptions {
      // Chromium gets its zone by CDP, which a `timezoneId` of the context would block (D5.5).
      return {
        hasTouch: pointer === 'touch',
        ...(world.engine === 'chromium' ? {} : { timezoneId: zone }),
      };
    },
    async pageMade(_page: Page) {
      if (world.engine !== 'chromium') return;
      await world.cdp.session('the time zone').send('Emulation.setTimezoneOverride', { timezoneId: zone });
    },
  };
}
