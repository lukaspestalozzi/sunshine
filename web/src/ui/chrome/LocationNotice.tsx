// A location notice (POS-2, POS-3, SITE-5; D4.11): one text and no action on the web, announced as a
// status message without moving the focus (LOOK-5), not styled as an error, and blocking nothing. The
// controller replaces it and takes it away after 8 s; the layout places it beside the buttons or above
// them (package 25).

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';

export function LocationNotice(): JSX.Element | null {
  const { location } = useApp();
  const notice = location.notice.value;
  if (notice === null) return null;
  return (
    <p data-testid="location-notice" class="card chrome-card chrome-notice" role="status">
      {notice.text}
    </p>
  );
}
