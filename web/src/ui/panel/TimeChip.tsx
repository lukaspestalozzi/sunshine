// The time chip, which opens the clock dialog (INFO-4; D4.11): `HH:mm`, followed by the UTC offset on a
// day whose offset changes (`panel-format.ts`).

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';
import { timeChipText } from './panel-format.ts';

export function TimeChip(): JSX.Element {
  const { router, selection } = useApp();
  return (
    <button
      type="button"
      class="btn panel-chip"
      data-testid="selected-time"
      onClick={() => router.openDialog('time-dialog')}
      style={{ fontWeight: 700 }}
    >
      {timeChipText(selection.time.value, selection.date.value, selection.zone.value)}
    </button>
  );
}
