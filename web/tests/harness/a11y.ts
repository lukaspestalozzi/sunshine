// Roles, names, values, announcements and the focus order (openspec/STEPS.md 6.15, D5.5), read
// from the DOM by the rules of the accessible-name computation. Package 02 wrote the interface;
// package 11 owns the file.

import type { Target } from './params.ts';
import { unwritten } from './unwritten.ts';
import type { World, WorldPart } from './world.ts';

export interface A11y extends WorldPart {
  /** The role of an element, as assistive technology gets it. */
  role(target: Target): Promise<string>;
  /** The accessible name of an element. */
  name(target: Target): Promise<string>;
  /** The value that an element announces; null when it has none. */
  value(target: Target): Promise<string | null>;
  /** What the app has announced through its live regions since the scenario's start, in order. */
  announcements(): Promise<string[]>;
}

export function createA11y(_world: World): A11y {
  const later = unwritten('accessibility checks', '11');
  return { role: later, name: later, value: later, announcements: later };
}
