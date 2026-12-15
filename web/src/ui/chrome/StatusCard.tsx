// The status card below the overlay toggle: the overlay's notice and its legend (VIEW-10, OVL-2,
// OVL-5, OVL-6; D4.11). A stub of package 04; package 27 writes it.

import type { JSX } from 'preact';
import type { OverlayNotice } from '../../engine/overlay-engine.ts';
import { useApp } from '../look/context.ts';

/** The notices whose text the spec gives (OVL-2, OVL-6); the text of `unavailable` is its owner's (D8 decision 12). */
const NOTICE: Readonly<Partial<Record<NonNullable<OverlayNotice>, string>>> = {
  'zoom-in': 'Zoom in to see sun and shade',
  computing: 'Computing sun and shade …',
};

export function StatusCard(): JSX.Element {
  const { overlay } = useApp();
  const kind = overlay.notice.value;
  const notice = kind === null ? undefined : NOTICE[kind];
  return (
    <div data-testid="overlay-status-card">
      {notice !== undefined && (
        <p data-testid="overlay-notice" role="status">
          {notice}
        </p>
      )}
      <ul data-testid="overlay-legend">
        <li data-testid="legend-shade">
          <span data-testid="legend-shade-swatch" aria-hidden="true" />
          {'Shade'}
        </li>
        <li data-testid="legend-unknown">
          <span data-testid="legend-unknown-swatch" aria-hidden="true" />
          {'Unknown'}
        </li>
      </ul>
    </div>
  );
}
