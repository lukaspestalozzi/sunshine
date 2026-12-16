// The slowed notice of the website (STATE-2, NETW-4; D4.11, D9 gap 6): while the website's own request
// limits have held a needed request back for 2 s or more (`ctx.scheduler.slowed`). The offline notice
// wins over it: `MapScreen` shows it only while online. Plain text on Paper, a status message.

import type { JSX } from 'preact';

/** STATE-2, exactly. */
export const SLOWED_TEXT = 'Loading slowed to spare the free map servers.';

export function SlowedNotice(): JSX.Element {
  return (
    <p data-testid="slowed-notice" class="card chrome-card chrome-notice" role="status">
      {SLOWED_TEXT}
    </p>
  );
}
