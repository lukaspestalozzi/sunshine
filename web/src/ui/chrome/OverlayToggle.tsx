// The overlay toggle `Off | Sun & shade` (OVL-1; D4.11). A stub of package 04: a `role="radiogroup"`
// of `role="radio"` buttons with `aria-checked` (D8); package 27 writes it.

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';

export function OverlayToggle(): JSX.Element {
  const { overlay } = useApp();
  const on = overlay.on.value;
  return (
    <div data-testid="overlay-toggle" role="radiogroup" aria-label="Overlay">
      {/* biome-ignore lint/a11y/useSemanticElements: D8's contract: the segments are buttons with the role radio */}
      <button type="button" role="radio" aria-checked={on ? 'false' : 'true'} data-testid="overlay-option-off">
        {'Off'}
      </button>
      {/* biome-ignore lint/a11y/useSemanticElements: D8's contract: the segments are buttons with the role radio */}
      <button type="button" role="radio" aria-checked={on ? 'true' : 'false'} data-testid="overlay-option-sun-shade">
        {'Sun & shade'}
      </button>
    </div>
  );
}
