// The offline notice (STATE-2; D4.11): while the browser reports no network. Plain text on Paper, not
// styled as an error, announced as a status message without moving the focus (LOOK-5), and it blocks
// nothing: it is one of the floating elements, placed clear of the others and of the crosshair.

import type { JSX } from 'preact';

/** STATE-2, exactly. */
export const OFFLINE_TEXT = 'You are offline. Map tiles may be missing.';

export function OfflineNotice(): JSX.Element {
  return (
    <p data-testid="offline-notice" class="card chrome-card chrome-notice" role="status">
      {OFFLINE_TEXT}
    </p>
  );
}
