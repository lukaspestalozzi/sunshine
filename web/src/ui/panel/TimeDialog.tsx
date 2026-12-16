// The clock dialog: the website's own `<dialog>` with two `<select>` elements, hours `00` to `23` and
// minutes `00` to `59`, `OK` and `Cancel` (INFO-4, SITE-4; D4.11, D8 decision 8). It is 24-hour whatever
// the browser's locale. It opens at the selected wall-clock time; `OK` sets the time picked on the
// selected date as CLOCK-2 resolves it, and `OK` on an unchanged time keeps the instant, also a second
// occurrence. Any other way of closing it changes nothing.

import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { toLocal } from '../../core/time.ts';
import { wallTimeOn } from '../../state/selection.ts';
import { useApp } from '../look/context.ts';
import { Dialog } from '../look/controls.tsx';

const two = (n: number): string => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const MINUTES = Array.from({ length: 60 }, (_, m) => m);

const selectStyle = {
  minHeight: 'var(--target)',
  minWidth: '5rem',
  padding: '0 0.75rem',
  borderRadius: '0.5rem',
  fontSize: 'var(--text-large)',
  fontVariantNumeric: 'tabular-nums',
};

export function TimeDialog(): JSX.Element {
  const { router, selection } = useApp();
  const [opened] = useState(() => {
    const l = toLocal(selection.time.peek(), selection.zone.peek());
    return { h: l.h, min: l.min };
  });
  const [hour, setHour] = useState(opened.h);
  const [minute, setMinute] = useState(opened.min);

  const ok = (): void => {
    if (hour !== opened.h || minute !== opened.min) {
      selection.setTime(wallTimeOn(selection.date.peek(), hour, minute, selection.zone.peek()));
    }
    router.closeDialog();
  };

  return (
    <Dialog
      testId="time-dialog"
      title="Select time"
      ok={{ testId: 'time-dialog-ok', onClick: ok }}
      cancel={{ testId: 'time-dialog-cancel' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
        <select
          data-part="hour"
          aria-label="Hour"
          value={String(hour)}
          style={selectStyle}
          onChange={(event) => setHour(Number((event.currentTarget as HTMLSelectElement).value))}
        >
          {HOURS.map((h) => (
            <option key={h} value={String(h)}>
              {two(h)}
            </option>
          ))}
        </select>
        <span aria-hidden="true" style={{ fontSize: 'var(--text-large)', fontWeight: 700 }}>
          :
        </span>
        <select
          data-part="minute"
          aria-label="Minute"
          value={String(minute)}
          style={selectStyle}
          onChange={(event) => setMinute(Number((event.currentTarget as HTMLSelectElement).value))}
        >
          {MINUTES.map((m) => (
            <option key={m} value={String(m)}>
              {two(m)}
            </option>
          ))}
        </select>
      </div>
    </Dialog>
  );
}
