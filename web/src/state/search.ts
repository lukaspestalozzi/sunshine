// The search: typing, the pause, saved matches, answers and choosing (FIND-1 to FIND-7; D4.10).
// A typed stub: package 24 writes it.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import type { Place } from '../core/search.ts';

export interface SearchEntry {
  readonly title: string;
  readonly line: string;
  readonly distance: string;
  readonly place: Place;
}

export interface SearchController {
  readonly text: ReadonlySignal<string>;
  readonly entries: ReadonlySignal<readonly SearchEntry[]>;
  /** FIND-3 */
  readonly notice: ReadonlySignal<string | null>;
  readonly noneFound: ReadonlySignal<boolean>;
  setText(text: string): void;
  /** FIND-7 */
  choose(index: number): void;
}

/** Inert: an empty text, no entry and no notice; typing and choosing do nothing. */
export function createSearchController(ctx: AppContext): SearchController {
  return {
    text: signal(''),
    entries: signal<readonly SearchEntry[]>([]),
    notice: signal<string | null>(null),
    noneFound: signal(false),
    setText(): void {},
    choose(): void {},
  };
}
