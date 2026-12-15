// Location and its permission (openspec/STEPS.md 4.4, D5.5): the stand-ins of
// `page/geolocation.ts` and `page/permissions.ts` and what the harness tells them. Package 02
// wrote the interface; package 07 owns the file.

import type { LatLon } from '../../src/core/types.ts';
import { unwritten } from './unwritten.ts';
import type { World, WorldPart } from './world.ts';

export interface Location extends WorldPart {
  /** The device is at a position from now on; null: no position can be found. */
  setPosition(position: (LatLon & { readonly accuracyM: number }) | null): Promise<void>;
  /** The user's answer to the permission prompt, now or when it next opens. */
  answerPrompt(answer: 'allow' | 'deny'): Promise<void>;
  /** Location is switched on or off on the device. */
  setSwitchedOn(on: boolean): Promise<void>;
  /** True while the permission prompt is open. */
  promptOpen(): Promise<boolean>;
}

export function createLocation(_world: World): Location {
  const later = unwritten('location', '07');
  return { setPosition: later, answerPrompt: later, setSwitchedOn: later, promptOpen: later };
}
