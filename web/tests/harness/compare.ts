// Comparing values as openspec/STEPS.md 3.8 says: a number within its tolerance, both ends
// included; a text exactly, or with each time or number inside a `{text-tolerance}`.

import type { Colour, TextTolerance } from './params.ts';

/** Float noise of the harness's own arithmetic, far below any tolerance of a step. */
const EPSILON = 1e-9;

/** 3.8: the value differs from the expected one by no more than the tolerance, both ends included. */
export function within(actual: number, expected: number, tolerance: number): boolean {
  return Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance + EPSILON;
}

/** 3.8 for `(±n %)`: relative to the expected value. */
export function withinPercent(actual: number, expected: number, percent: number): boolean {
  return within(actual, expected, (Math.abs(expected) * percent) / 100);
}

/** 3.8 for a colour: each channel within the tolerance. */
export function colourWithin(actual: Colour, expected: Colour, perChannel: number): boolean {
  return (
    within(actual.r, expected.r, perChannel) &&
    within(actual.g, expected.g, perChannel) &&
    within(actual.b, expected.b, perChannel)
  );
}

type Part = { readonly literal: string } | { readonly value: number; readonly written: string };

// A sign belongs to a number only at the start of a word: `UTC-5` and `10:09–14:51` hold no negative number.
const NUMBER = /(?<![\w.:])[-−]?\d+(?:\.\d+)?|\d+(?:\.\d+)?/g;
const TIME = /(?<![\d:])(?:[01]\d|2[0-3]):[0-5]\d(?![\d:])/g;

function parts(text: string, pattern: RegExp, value: (written: string) => number): Part[] {
  const out: Part[] = [];
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    out.push({ literal: text.slice(last, m.index) });
    out.push({ value: value(m[0]), written: m[0] });
    last = m.index + m[0].length;
  }
  out.push({ literal: text.slice(last) });
  return out;
}

const minutes = (written: string): number => Number(written.slice(0, 2)) * 60 + Number(written.slice(3));
const numeric = (written: string): number => Number(written.replace('−', '-'));

/**
 * Step 102 and its like: null when the text is as expected, else why it is not. Without a tolerance the texts
 * are equal code point by code point. With one, each `HH:mm` time or each number may differ by that much and
 * all else is equal: the same number of times or numbers, and the same text around them. Times are compared
 * around midnight, since a text holds no date.
 */
export function textDifference(actual: string, expected: string, tolerance: TextTolerance | null): string | null {
  if (actual === expected) return null;
  if (tolerance === null) return `found \`${actual}\``;
  const [pattern, value] = tolerance.kind === 'time' ? [TIME, minutes] : [NUMBER, numeric];
  const a = parts(actual, pattern, value);
  const e = parts(expected, pattern, value);
  if (a.length !== e.length) return `found \`${actual}\``;
  for (const [i, want] of e.entries()) {
    const got = a[i]!;
    if ('literal' in want) {
      if (!('literal' in got) || got.literal !== want.literal) return `found \`${actual}\``;
      continue;
    }
    if (!('value' in got)) return `found \`${actual}\``;
    let difference = Math.abs(got.value - want.value);
    let allowed = tolerance.value;
    if (tolerance.kind === 'time') difference = Math.min(difference, 1440 - difference);
    if (tolerance.kind === 'percent') allowed = (Math.abs(want.value) * tolerance.value) / 100;
    if (difference > allowed + EPSILON) {
      return `found \`${actual}\`: ${got.written} differs from ${want.written} by more than the tolerance`;
    }
  }
  return null;
}
