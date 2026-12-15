// Addresses that the app opens outside itself (steps 111 and 112, D5.5): the new tab's address is
// recorded and the tab closed before it loads. Package 02 wrote the interface; package 11 owns the
// file.

import type { World, WorldPart } from './world.ts';

export interface Links extends WorldPart {
  /** The addresses that the app has opened in another tab or app, in order. */
  opened(): readonly string[];
}

export function createLinks(_world: World): Links {
  const opened: string[] = [];
  return { opened: () => opened };
}
