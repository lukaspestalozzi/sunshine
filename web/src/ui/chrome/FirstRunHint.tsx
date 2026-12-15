// The first-run hint: its text, the attribution lines and `Got it` (VIEW-12; D4.11). A stub of
// package 04; package 25 writes it.

import type { JSX } from 'preact';
import { Button } from '../look/controls.tsx';
import { AttributionLines } from './Attribution.tsx';

export function FirstRunHint(): JSX.Element {
  return (
    <div data-testid="first-run-hint">
      <p data-testid="first-run-hint-text">
        {'Drag the map or tap a point to place the crosshair. Drag the timeline to change the time.'}
      </p>
      <AttributionLines />
      <Button testId="first-run-hint-got-it" label="Got it" kind="filled" onClick={() => {}} />
    </div>
  );
}
