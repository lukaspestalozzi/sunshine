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

/**
 * ABOUT-1's two lines. Each part of the first line is an inline block, so that a line that does not
 * fit breaks right after the `|` and a part that still does not fit wraps between words (UI-50).
 */
export function AttributionLines() {
  return (
    <div class="attribution-lines">
      <p>
        <span class="attribution-part">
          Map data: © <Link href="https://www.openstreetmap.org/copyright">OpenStreetMap</Link> contributors, SRTM |
        </span>{' '}
        <span class="attribution-part">
          Map style: © <Link href="https://opentopomap.org">OpenTopoMap</Link> (
          <Link href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</Link>)
        </span>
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
    // Its own border box is its visible bounds, not that of the button marked inside it (BOUNDS_MARKER).
    <section
      class="top-card first-run-hint"
      data-testid="first-run-hint"
      data-visible-bounds
      aria-label="First-run hint"
    >
      <p class="hint-text">Drag the map or tap a point to place the crosshair. Drag the timeline to change the time.</p>
      <AttributionLines />
      <div class="card-actions">
        <button
          type="button"
          class="primary-button"
          data-testid="first-run-hint-got-it"
          onClick={() => topCard.dismissHint()}
        >
          <span class="primary-button-face" data-visible-bounds>
            Got it
          </span>
        </button>
      </div>
    </section>
  );
}

export function AttributionCard() {
  return (
    <section class="top-card attribution-card" data-testid="attribution" aria-label="Map attribution">
      <AttributionLines />
    </section>
  );
}

/** UI-12: a 32 pt circle in a 48 × 48 pt touch box. */
export function AttributionButton() {
  const { topCard } = useApp();
  return (
    <button
      type="button"
      class="attribution-button"
      data-testid="attribution-button"
      data-symbol="info"
      aria-label="Map attribution"
      onClick={() => topCard.expand()}
    >
      <span class="attribution-circle" data-visible-bounds>
        <Icon name="info" size={20} />
      </span>
    </button>
  );
}
