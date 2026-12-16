// The attribution card with the two lines of SRC-2, and the button that opens it again (VIEW-13, SRC-2;
// D4.11).
//
// The card is expanded at every launch (STATE-3). It collapses at the first gesture or tap on the map, or
// 5 s of the device's clock after the launch, whichever comes first; taps on the card, on its links or on
// other controls do not collapse it (findings: VIEW-13). While it is collapsed, or hidden for lack of
// room, the attribution button opens it again, and the 5 s count from that tap. `Got it` of the first-run
// hint collapses it (VIEW-12). The 5 s run on `Platform.clock` (STEPS 5.1). It changes at once, without a
// motion (LOOK-4 lists none for it).

import { type ReadonlySignal, signal } from '@preact/signals';
import type { JSX } from 'preact';
import type { Clock, TimerId } from '../../platform/types.ts';
import { IconButton, Link } from '../look/controls.tsx';

/** VIEW-13: how long the card stays expanded after the launch or after a tap of its button. */
export const ATTRIBUTION_OPEN_MS = 5000;

export interface AttributionCard {
  readonly expanded: ReadonlySignal<boolean>;
  /** Bumps at each tap of the attribution button: the layout keeps the card for its 5 s. */
  readonly opened: ReadonlySignal<number>;
  /** The attribution button: expanded again, for 5 s from now. */
  open(): void;
  /** A gesture or tap on the map, or `Got it`. */
  collapse(): void;
  dispose(): void;
}

/** The card's state from the launch on: expanded, and collapsing after 5 s. */
export function createAttributionCard(clock: Clock): AttributionCard {
  const expanded = signal(true);
  const opened = signal(0);
  let timer: TimerId | null = null;
  const stop = (): void => {
    if (timer !== null) clock.clearTimeout(timer);
    timer = null;
  };
  const arm = (): void => {
    stop();
    timer = clock.setTimeout(
      () => {
        timer = null;
        expanded.value = false;
      },
      ATTRIBUTION_OPEN_MS,
      'attribution card',
    );
  };
  arm();
  return {
    expanded,
    opened,
    open(): void {
      expanded.value = true;
      opened.value = opened.peek() + 1;
      arm();
    },
    collapse(): void {
      stop();
      expanded.value = false;
    },
    dispose: stop,
  };
}

/** The two attribution lines with their links, for the attribution card and for the first-run hint
 *  (VIEW-12), whichever shows (SRC-2). Each line reads as SRC-2 writes it. */
export function AttributionLines(): JSX.Element {
  return (
    <div class="attribution-lines">
      <p data-testid="attribution-map">
        {'Map data: © '}
        <Link href="https://www.openstreetmap.org/copyright">OpenStreetMap</Link>
        {' contributors, SRTM | Map style: © '}
        <Link href="https://opentopomap.org">OpenTopoMap</Link>
        {' ('}
        <Link href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</Link>
        {')'}
      </p>
      <p data-testid="attribution-elevation">
        {'Elevation: © '}
        <Link href="https://mapterhorn.com/attribution/">Mapterhorn</Link>
        {' and its sources'}
      </p>
    </div>
  );
}

/** The expanded card; `MapScreen` shows it while the card is expanded and the hint does not show. */
export function Attribution(): JSX.Element {
  return (
    <section data-testid="attribution" class="card chrome-card attribution-card" aria-label="Map attribution">
      <AttributionLines />
    </section>
  );
}

/** The button that opens the card again (VIEW-13), named `Map attribution` (LOOK-5). */
export function AttributionButton(props: { card: AttributionCard }): JSX.Element {
  return (
    <IconButton testId="attribution-button" icon="info" name="Map attribution" onClick={() => props.card.open()} />
  );
}
