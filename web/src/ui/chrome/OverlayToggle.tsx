// The overlay toggle `Off | Sun & shade` (OVL-1, VIEW-10, LOOK-1, LOOK-5; D4.11, D8): a
// `role="radiogroup"` of two `role="radio"` buttons with `aria-checked`. The `|` of VIEW-10 is the border
// between the two segments, no text (findings, c5). The selected segment is Sun with Ink text and an Ink
// edge (LOOK-1: "what is selected"); each segment is a touch target of at least 48 × 48 pt (LOOK-5). The
// segments are blocks, so that the toggle's text reads `Off Sun & shade`.

import type { CSSProperties, JSX } from 'preact';
import { useApp } from '../look/context.ts';

const GROUP: CSSProperties = {
  display: 'flex',
  width: 'max-content',
  maxWidth: '100%',
  padding: '0.25rem',
  gap: '0.25rem',
  borderRadius: 'calc(var(--target) / 2 + 0.25rem)',
  background: 'var(--c-paper)',
  boxShadow: 'var(--shadow)',
};

const segment = (selected: boolean): CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minWidth: 'var(--target)',
  minHeight: 'var(--target)',
  margin: 0,
  padding: '0.25rem 1rem',
  border: `0.125rem solid ${selected ? 'var(--c-ink)' : 'transparent'}`,
  borderRadius: 'calc(var(--target) / 2)',
  background: selected ? 'var(--c-sun)' : 'var(--c-paper)',
  color: 'var(--c-ink)',
  font: 'inherit',
  fontSize: 'var(--text-body)',
  fontWeight: 700,
  whiteSpace: 'nowrap',
  cursor: 'pointer',
  touchAction: 'manipulation',
});

export function OverlayToggle(): JSX.Element {
  const { overlay } = useApp();
  const on = overlay.on.value;
  return (
    <div data-testid="overlay-toggle" role="radiogroup" aria-label="Overlay" style={GROUP}>
      {/* biome-ignore lint/a11y/useSemanticElements: D8's contract: the segments are buttons with the role radio */}
      <button
        type="button"
        role="radio"
        aria-checked={on ? 'false' : 'true'}
        data-testid="overlay-option-off"
        style={segment(!on)}
        onClick={() => overlay.setOn(false)}
      >
        {'Off'}
      </button>
      {/* biome-ignore lint/a11y/useSemanticElements: D8's contract: the segments are buttons with the role radio */}
      <button
        type="button"
        role="radio"
        aria-checked={on ? 'true' : 'false'}
        data-testid="overlay-option-sun-shade"
        style={segment(on)}
        onClick={() => overlay.setOn(true)}
      >
        {'Sun & shade'}
      </button>
    </div>
  );
}
