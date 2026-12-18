// The state of the attribution card (VIEW-13; change web-0-13); `Attribution.tsx` says what it does.

import { type ReadonlySignal, signal } from '@preact/signals';
import type { Clock, TimerId } from '../../platform/types.ts';

/** VIEW-13: how long the card stays expanded after the launch. */
export const ATTRIBUTION_OPEN_MS = 5000;

export interface AttributionCard {
  readonly expanded: ReadonlySignal<boolean>;
  /** The button has been tapped since the launch: the card stays as the button left it (VIEW-13), and a
   *  card that it opened does not hide for lack of room (VIEW-11). */
  readonly byButton: ReadonlySignal<boolean>;
  /** A tap of the attribution button: closes the card where it is `shown`, else opens it. */
  toggle(shown: boolean): void;
  /** A gesture or tap on the map: collapses the card that the launch expanded; nothing once the button was
   *  tapped. */
  collapse(): void;
  /** `Got it` (VIEW-12): the card is collapsed. */
  dismiss(): void;
  dispose(): void;
}

/** The card's state from the launch on: expanded, and collapsing after 5 s. */
export function createAttributionCard(clock: Clock): AttributionCard {
  const expanded = signal(true);
  const byButton = signal(false);
  let timer: TimerId | null = clock.setTimeout(
    () => {
      timer = null;
      expanded.value = false;
    },
    ATTRIBUTION_OPEN_MS,
    'attribution card',
  );
  const stop = (): void => {
    if (timer !== null) clock.clearTimeout(timer);
    timer = null;
  };
  return {
    expanded,
    byButton,
    toggle(shown: boolean): void {
      stop();
      byButton.value = true;
      expanded.value = !shown;
    },
    collapse(): void {
      if (byButton.peek()) return;
      stop();
      expanded.value = false;
    },
    dismiss(): void {
      stop();
      expanded.value = false;
    },
    dispose: stop,
  };
}
