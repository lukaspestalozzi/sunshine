// How a component reaches the app's services, and the readable states of the tests (D4.5, D5.3).
// A stub of package 04: package 18 owns the look.

import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { AppContext } from '../../app/context.ts';
import type { Instant } from '../../core/types.ts';

const Context = createContext<AppContext | null>(null);

/** Gives the components below it the app's services: `h(AppProvider, { value: ctx }, h(App, {}))`. */
export const AppProvider = Context.Provider;

/** The app's services (D4.5). */
export function useApp(): AppContext {
  const ctx = useContext(Context);
  if (ctx === null) throw new Error('useApp: no component above provides the app context');
  return ctx;
}

/** The readable states of `openspec/STEPS.md` 10.3 as the attributes `data-<state>` of the element that
 *  carries the test id, or nothing in use: they exist only while the harness's seed is set (D5.3 item 4,
 *  D9 gap 10). A state that is null or undefined is left out. Call it while a component renders. */
export function testStates(
  states: Readonly<Record<string, string | number | null | undefined>>,
): Record<`data-${string}`, string> {
  const attributes: Record<`data-${string}`, string> = {};
  if (useApp().platform.seed === null) return attributes;
  for (const [state, value] of Object.entries(states)) {
    if (value !== null && value !== undefined) attributes[`data-${state}`] = String(value);
  }
  return attributes;
}

/** An instant as a readable state writes it: ISO 8601 in UTC with seconds, `2025-12-21T11:00:00Z` (D5.3). */
export function isoInstant(t: Instant): string {
  return new Date(Math.floor(t / 1000) * 1000).toISOString().replace('.000Z', 'Z');
}

/** The test id of an option of the single-choice dialog (10.1): `choice-option-` and the option's text in
 *  lower case, with every run of characters other than letters and digits written as one `-`, and none at
 *  either end: `Degrees, minutes, seconds` gives `choice-option-degrees-minutes-seconds`. */
export function choiceOptionTestId(option: string): string {
  const name = option
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `choice-option-${name}`;
}
