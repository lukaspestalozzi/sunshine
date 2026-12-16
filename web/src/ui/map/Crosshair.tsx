// The crosshair at the centre of the map view (VIEW-7; D4.11). Its centre is the centre of `#map`, the
// whole map view, whatever floats over the map; its position is the selected location. It takes no input:
// a tap on it is a tap on the map.

import type { JSX } from 'preact';

/** The crosshair's box, in pt: its centre is the map's. */
export const CROSSHAIR_PT = 32;

const half = CROSSHAIR_PT / 2;

export function Crosshair(): JSX.Element {
  return (
    <div
      data-testid="crosshair"
      aria-hidden="true"
      style={{
        position: 'absolute',
        left: `calc(50% - ${half}px)`,
        top: `calc(50% - ${half}px)`,
        width: `${CROSSHAIR_PT}px`,
        height: `${CROSSHAIR_PT}px`,
        pointerEvents: 'none',
      }}
    >
      <svg
        width={CROSSHAIR_PT}
        height={CROSSHAIR_PT}
        viewBox={`0 0 ${CROSSHAIR_PT} ${CROSSHAIR_PT}`}
        style={{ display: 'block' }}
        aria-hidden="true"
      >
        <title>Crosshair</title>
        {/* A Paper halo under Ink lines, so that the cross shows on every map colour; the middle stays open. */}
        <g stroke="var(--c-paper)" stroke-width="5" stroke-linecap="round" fill="none">
          <path d={`M${half} 3V${half - 5}M${half} ${half + 5}V${CROSSHAIR_PT - 3}`} />
          <path d={`M3 ${half}H${half - 5}M${half + 5} ${half}H${CROSSHAIR_PT - 3}`} />
        </g>
        <g stroke="var(--c-ink)" stroke-width="2" stroke-linecap="round" fill="none">
          <path d={`M${half} 3V${half - 5}M${half} ${half + 5}V${CROSSHAIR_PT - 3}`} />
          <path d={`M3 ${half}H${half - 5}M${half + 5} ${half}H${CROSSHAIR_PT - 3}`} />
        </g>
      </svg>
    </div>
  );
}
