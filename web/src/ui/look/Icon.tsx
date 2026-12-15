// An icon of Material Symbols Rounded (LOOK-2; D4.11). A stub of package 04: it draws a plain disc
// in the symbol's place; package 18 inlines the symbols' SVG.

import type { JSX } from 'preact';
import { testStates } from './context.ts';

/** The owner narrows it to the symbols in use. */
export type IconName = string;

/** The readable states `symbol` and `symbol-set` of 10.3, under the hook's switch (D5.3 item 13). */
export function Icon(props: { name: IconName; filled?: boolean; size?: number }): JSX.Element {
  return (
    <span
      class="icon"
      aria-hidden="true"
      {...testStates({ symbol: props.name, 'symbol-set': 'Material Symbols Rounded' })}
    />
  );
}
