// The date chip, which opens the date dialog (INFO-4; D4.11): `<Weekday> <d> <Mon>`, with the year only
// when it is not the current year of the device's clock. The current year changes at the next new year,
// by a timer for that instant (D5.1: nothing polls).

import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { dayWindow, formatDate, toLocal } from '../../core/time.ts';
import { useApp } from '../look/context.ts';

export function DateChip(): JSX.Element {
  const { platform, router, selection } = useApp();
  const zone = selection.zone.value;
  const date = selection.date.value;
  const [year, setYear] = useState(() => toLocal(platform.clock.now(), zone).y);
  useEffect(() => {
    const clock = platform.clock;
    const now = clock.now();
    const current = toLocal(now, zone).y;
    if (current !== year) setYear(current);
    const next = dayWindow({ y: current + 1, m: 1, d: 1 }, zone).start;
    const id = clock.setTimeout(() => setYear(toLocal(clock.now(), zone).y), next - now, 'date chip: a new year');
    return () => clock.clearTimeout(id);
  }, [zone, year]);
  return (
    <button
      type="button"
      class="btn panel-chip"
      data-testid="date-button"
      onClick={() => router.openDialog('date-dialog')}
      style={{ fontWeight: 700 }}
    >
      {formatDate(date, { year: date.y !== year })}
    </button>
  );
}
