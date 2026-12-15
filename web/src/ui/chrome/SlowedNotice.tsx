// The slowed notice of the website (STATE-2, NETW-4; D4.11). A stub of package 04; package 25
// writes it.

import type { JSX } from 'preact';

export function SlowedNotice(): JSX.Element {
  return (
    <p data-testid="slowed-notice" role="status">
      {'Loading slowed to spare the free map servers.'}
    </p>
  );
}
