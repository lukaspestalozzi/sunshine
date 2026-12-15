// The date dialog: the website's own `<dialog>` with `OK` and `Cancel` (INFO-4, SITE-4; D4.11,
// D8 decision 8). A stub of package 04: the dialog's frame; package 23 writes the month's grid.

import type { JSX } from 'preact';
import { Dialog } from '../look/controls.tsx';

export function DateDialog(): JSX.Element {
  return (
    <Dialog
      testId="date-dialog"
      title="Select date"
      ok={{ testId: 'date-dialog-ok', onClick: () => {} }}
      cancel={{ testId: 'date-dialog-cancel' }}
    >
      {null}
    </Dialog>
  );
}
