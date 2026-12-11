/**
 * The keys of the focused tape (TIME-12, WEB-11, UI-46; architecture §11 D62): Left and Right are
 * `Earlier` and `Later` as WEB-11 says. Up and Down, and Page Up and Page Down, are the keys that a
 * slider takes in the browser's own controls and that screen readers send for its adjustments
 * (decrease, increase): they act as `Earlier` and `Later` too.
 */

export type TapeAdjustment = 'earlier' | 'later';

const KEYS: Readonly<Record<string, TapeAdjustment>> = {
  ArrowLeft: 'earlier',
  ArrowDown: 'earlier',
  PageDown: 'earlier',
  ArrowRight: 'later',
  ArrowUp: 'later',
  PageUp: 'later',
};

/** The adjustment of a key on the focused tape, or undefined: the key does something else. */
export function tapeAdjustment(event: {
  readonly key: string;
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
}): TapeAdjustment | undefined {
  if (event.altKey || event.ctrlKey || event.metaKey) return undefined;
  return KEYS[event.key];
}
