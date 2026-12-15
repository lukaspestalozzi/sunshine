// The offline notice (STATE-2; D4.11). A stub of package 04; package 25 writes it.

import type { JSX } from 'preact';

export function OfflineNotice(): JSX.Element {
  return (
    <p data-testid="offline-notice" role="status">
      {'You are offline. Map tiles may be missing.'}
    </p>
  );
}
