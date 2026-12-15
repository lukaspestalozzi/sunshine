// The visible text of 3.4 (openspec/STEPS.md 6.10): an element's text as a user reads it, its
// lines, and the comparison with a tolerance. Package 02 wrote what steps 100 and 102 need;
// package 11 owns the file.

import { textDifference } from './compare.ts';
import { type Target, type TextTolerance, targetText } from './params.ts';
import type { World, WorldPart } from './world.ts';

export interface TextPart extends WorldPart {
  /** The visible text of the one element of a target (3.4). Fails when the target is not on the screen or
   *  is hidden. */
  of(target: Target, within?: Target): Promise<string>;
  /** Step 102: fails, with what was found, unless the target's visible text equals the text within the
   *  tolerance. */
  expect(target: Target, expected: string, tolerance: TextTolerance | null): Promise<void>;
}

export function createText(world: World): TextPart {
  const of = async (target: Target, within?: Target): Promise<string> => {
    const locator = await world.one(target, within);
    if (!(await world.dom(locator, 'shown'))) throw new Error(`${targetText(target)} is hidden`);
    return world.dom(locator, 'visibleText');
  };
  return {
    of,
    async expect(target, expected, tolerance) {
      const actual = await of(target);
      const difference = textDifference(actual, expected, tolerance);
      if (difference !== null) throw new Error(difference);
    },
  };
}
