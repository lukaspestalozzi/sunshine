// What a scenario notes in one step and compares in a later one (steps 221, 222 and 226): texts and
// bounds by the target they were read from. Package 02 wrote the store; package 10 owns the file.
//
// The forms of a note, which steps 222 and 226 read:
//   a text    a string: the element's visible text (3.4), as `world.text.of` reads it;
//   bounds    a `Box` of `boxes.ts`: the element's visible bounds in pt (6.11), as `world.boxes.of` reads
//             them, so that step 226 compares bounds read the one way.

import type { Box } from './boxes.ts';
import type { World, WorldPart } from './world.ts';

export interface Notes extends WorldPart {
  /** Notes a value under a name; a second note of one name replaces the first. */
  note(name: string, value: unknown): void;
  /** The value noted under a name. Fails when nothing was noted: a check without its note is no check. */
  noted(name: string): unknown;
  /** The text noted under a name (step 222). Fails when nothing, or bounds, were noted under it. */
  text(name: string): string;
  /** The bounds noted under a name (step 226). Fails when nothing, or a text, was noted under it. */
  bounds(name: string): Box;
}

/** Whether a value is a box of `boxes.ts`. */
export function isBox(value: unknown): value is Box {
  if (typeof value !== 'object' || value === null) return false;
  const box = value as Record<string, unknown>;
  return ['x', 'y', 'width', 'height'].every((k) => typeof box[k] === 'number' && Number.isFinite(box[k]));
}

export function createNotes(_world: World): Notes {
  const notes = new Map<string, unknown>();
  const noted = (name: string): unknown => {
    if (!notes.has(name)) throw new Error(`nothing was noted as \`${name}\`: the step that notes it has not run`);
    return notes.get(name);
  };
  return {
    note(name, value) {
      notes.set(name, value);
    },
    noted,
    text(name) {
      const value = noted(name);
      if (typeof value !== 'string') throw new Error(`\`${name}\` was noted as bounds, not as a text`);
      return value;
    },
    bounds(name) {
      const value = noted(name);
      if (!isBox(value)) throw new Error(`\`${name}\` was noted as a text, not as bounds`);
      return value;
    },
  };
}
