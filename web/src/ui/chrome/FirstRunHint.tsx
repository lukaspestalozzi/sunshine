// The first-run hint: its text, the attribution lines and `Got it` (VIEW-12; D4.11). It is the top card
// from the first launch until the user taps `Got it`, which dismisses it for good (STATE-4) and leaves
// the attribution card collapsed (VIEW-13). It is not modal; `MapScreen` hides it while `Sun & shade` is
// selected and shows it again with `Off`, and while the attribution card that its button opened stands in
// its place (VIEW-13).

import type { JSX } from 'preact';
import { Button } from '../look/controls.tsx';
import { AttributionLines } from './Attribution.tsx';

/** VIEW-12, exactly. */
export const HINT_TEXT = 'Drag the map or tap a point to place the crosshair. Drag the timeline to change the time.';

export function FirstRunHint(props: { onGotIt(): void }): JSX.Element {
  return (
    <section data-testid="first-run-hint" class="card chrome-card first-run-hint" aria-label="Getting started">
      <p data-testid="first-run-hint-text" class="first-run-hint-text">
        {HINT_TEXT}
      </p>
      <AttributionLines />
      <div class="first-run-hint-actions">
        <Button testId="first-run-hint-got-it" label="Got it" kind="filled" onClick={() => props.onGotIt()} />
      </div>
    </section>
  );
}
