// The information panel (INFO-3; D4.11). Top to bottom: the date chip, the time chip and `Now`, a row that
// stays in place; below it, in the part that scrolls, the state badge and the headline, the time tape, the
// footer with the `Details` toggle and the progress, and, when expanded, the details. The toggle keeps its
// state across launches (INFO-9, STATE-4). The panel hosts the dialogs of the chips while the router has
// one of them open.
//
// The map screen's layout (package 25) gives the panel its box: `#sun-panel` is as wide as its parent and at
// most as high (a definite height or max-height of the parent), and the part below the row scrolls when the
// rest does not fit. Its width never follows its content, so that the needle stays where it is.

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';
import { Icon } from '../look/Icon.tsx';
import { DateChip } from './DateChip.tsx';
import { DateDialog } from './DateDialog.tsx';
import { Details } from './Details.tsx';
import { Headline } from './Headline.tsx';
import { NowButton } from './NowButton.tsx';
import { StateBadge } from './StateBadge.tsx';
import { TapeProgress } from './TapeProgress.tsx';
import { TimeChip } from './TimeChip.tsx';
import { TimeDialog } from './TimeDialog.tsx';
import { TimeTape } from './TimeTape.tsx';
import './panel.css';

/** INFO-1: the panel determines the crosshair's altitude while it is shown, also with the details that show it
 *  collapsed; it draws nothing. A component of its own, so that only it follows the altitude (package 30). */
function AltitudeNeed(): null {
  const { point } = useApp();
  void point.altitude.value;
  return null;
}

export function SunPanel(): JSX.Element {
  const { router, settings } = useApp();
  const expanded = settings.kept.value.detailsExpanded;
  const dialog = router.dialog.value;
  return (
    <section
      data-testid="sun-panel"
      class="card"
      aria-label="Sun information"
      style={{
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box',
        width: '100%',
        maxHeight: '100%',
        minHeight: 0,
        overflow: 'hidden',
      }}
    >
      <div
        class="panel-chips"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          flex: '0 0 auto',
        }}
      >
        <DateChip />
        <TimeChip />
        <NowButton />
      </div>
      <div
        style={{
          flex: '1 1 auto',
          minHeight: 0,
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          // The side margins shrink as the text grows (12 pt at 100 %, 8 pt at 200 %), so that a period with two
          // UTC offsets still fits on one line of the headline (INFO-8).
          padding: '0.25rem clamp(4px, calc(16px - 0.25rem), 0.75rem) 0.75rem',
        }}
      >
        {/* The badge, then the headline flowing beside and below it: a line of the headline may use the whole
            width under the badge, so that no period is wider than its line at a large text size (INFO-8). */}
        <div style={{ paddingBottom: '0.5rem' }}>
          <StateBadge />
          <Headline />
        </div>
        <TimeTape />
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.5rem',
            paddingTop: '0.25rem',
          }}
        >
          <button
            type="button"
            class="btn"
            data-testid="details-toggle"
            aria-label="Show details"
            aria-expanded={expanded ? 'true' : 'false'}
            onClick={() => settings.keep('detailsExpanded', !expanded)}
            style={{ paddingInline: '0.5rem' }}
          >
            {'Details'}
            <Icon name={expanded ? 'keyboard_arrow_up' : 'keyboard_arrow_down'} />
          </button>
          <TapeProgress />
        </div>
        {expanded ? <Details /> : <AltitudeNeed />}
      </div>
      {dialog === 'date-dialog' && <DateDialog />}
      {dialog === 'time-dialog' && <TimeDialog />}
    </section>
  );
}
