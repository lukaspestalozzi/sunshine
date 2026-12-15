// What a scenario notes in one step and compares in a later one (steps 221, 222 and 226): texts and
// bounds by the target they were read from. Package 02 wrote the store; package 10 owns the file.

import type { World, WorldPart } from './world.ts';

export interface Notes extends WorldPart {
  /** Notes a value under a name; a second note of one name replaces the first. */
  note(name: string, value: unknown): void;
  /** The value noted under a name. Fails when nothing was noted: a check without its note is no check. */
  noted(name: string): unknown;
}

export function createNotes(_world: World): Notes {
  const notes = new Map<string, unknown>();
  return {
    note(name, value) {
      notes.set(name, value);
    },
    noted(name) {
      if (!notes.has(name)) throw new Error(`nothing was noted as ${name}: the step that notes it has not run`);
      return notes.get(name);
    },
  };
}
