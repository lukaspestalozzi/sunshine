// Typing, keys, switches, sliders, the date and clock dialogs, scrolling (openspec/STEPS.md 6.9).
// Package 02 wrote the interface; package 10 owns the file.

import type { Target } from './params.ts';
import { unwritten } from './unwritten.ts';
import type { World, WorldPart } from './world.ts';

export interface Controls extends WorldPart {
  /** Types a text into a field, key by key, replacing what it holds. */
  type(field: Target, text: string): Promise<void>;
  /** Presses a key, by its name in `KeyboardEvent.key`. */
  press(key: string): Promise<void>;
  /** Scrolls an element so far that a target inside it is in view. */
  scrollTo(target: Target): Promise<void>;
}

export function createControls(_world: World): Controls {
  const later = unwritten('controls', '10');
  return { type: later, press: later, scrollTo: later };
}
