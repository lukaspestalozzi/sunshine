/**
 * The top card of the map screen: the first-run hint (MAP-14, UI-20) or the attribution card
 * (ABOUT-1, UI-50), and the attribution button. Links open in a new tab (WEB-16) and keep the
 * referrer (NET-2 is about requests; `noopener` alone keeps the opener out).
 */
import { useApp } from '../context';
import { Icon } from '../icons/Icon';

function Link({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noopener">
      {children}
    </a>
  );
}

/** ABOUT-1's two lines; a line that does not fit breaks right after the `|` (UI-50). */
export function AttributionLines() {
  return (
    <div class="attribution-lines">
      <p>
        Map data: © <Link href="https://www.openstreetmap.org/copyright">OpenStreetMap</Link> contributors, SRTM |
        <wbr /> Map style: © <Link href="https://opentopomap.org">OpenTopoMap</Link> (
        <Link href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</Link>)
      </p>
      <p>
        Elevation: © <Link href="https://mapterhorn.com/attribution/">Mapterhorn</Link> and its sources
      </p>
    </div>
  );
}

export function FirstRunHint() {
  const { topCard } = useApp();
  return (
    <section class="card top-card" data-testid="first-run-hint" aria-label="First-run hint">
      <p>Drag the map or tap a point to place the crosshair. Drag the timeline to change the time.</p>
      <AttributionLines />
      <div class="card-actions">
        <button type="button" class="primary" data-testid="first-run-hint-got-it" onClick={() => topCard.dismissHint()}>
          Got it
        </button>
      </div>
    </section>
  );
}

export function AttributionCard() {
  return (
    <section class="card top-card" data-testid="attribution" aria-label="Map attribution">
      <AttributionLines />
    </section>
  );
}

export function AttributionButton() {
  const { topCard } = useApp();
  return (
    <button
      type="button"
      class="round-button attribution-button"
      data-testid="attribution-button"
      data-symbol="info"
      aria-label="Map attribution"
      onClick={() => topCard.expand()}
    >
      <Icon name="info" />
    </button>
  );
}
