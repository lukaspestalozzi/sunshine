// The information panel: the chips and `Now`, the badge and the headline, the time tape, the
// footer and the details (INFO-3; D4.11). A stub of package 04: the parts in their order, and the
// dialog that the router names; package 23 writes the panel.

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';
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

export function SunPanel(): JSX.Element {
  const { router, settings } = useApp();
  const expanded = settings.kept.value.detailsExpanded;
  const dialog = router.dialog.value;
  return (
    <section data-testid="sun-panel" aria-label="Sun information">
      <div>
        <DateChip />
        <TimeChip />
        <NowButton />
      </div>
      <div>
        <StateBadge />
        <Headline />
      </div>
      <TimeTape />
      <div>
        <button
          type="button"
          data-testid="details-toggle"
          aria-label="Show details"
          aria-expanded={expanded ? 'true' : 'false'}
        >
          {'Details'}
        </button>
        <TapeProgress />
      </div>
      {expanded && <Details />}
      {dialog === 'date-dialog' && <DateDialog />}
      {dialog === 'time-dialog' && <TimeDialog />}
    </section>
  );
}
