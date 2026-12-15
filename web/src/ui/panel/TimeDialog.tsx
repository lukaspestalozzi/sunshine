// The clock dialog: the website's own `<dialog>` with two `<select>` elements, hours `00` to `23`
// and minutes `00` to `59`, `OK` and `Cancel` (INFO-4, SITE-4; D4.11, D8 decision 8). A stub of
// package 04: the dialog with its two selects; package 23 writes it.

import type { JSX } from 'preact';
import { Dialog } from '../look/controls.tsx';

const two = (n: number): string => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, h) => two(h));
const MINUTES = Array.from({ length: 60 }, (_, m) => two(m));

export function TimeDialog(): JSX.Element {
  return (
    <Dialog
      testId="time-dialog"
      title="Select time"
      ok={{ testId: 'time-dialog-ok', onClick: () => {} }}
      cancel={{ testId: 'time-dialog-cancel' }}
    >
      <select data-part="hour" aria-label="Hour">
        {HOURS.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
      <select data-part="minute" aria-label="Minute">
        {MINUTES.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
    </Dialog>
  );
}
