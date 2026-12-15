// The dialog with the notices of the bundled libraries (CFG-3; D4.11, D8 decision 9). A stub of
// package 04: the dialog's frame, under the test id `licences-dialog`, which is the website's own
// (10.1); package 22 lists the notices of `src/generated/notices.json`.

import type { JSX } from 'preact';
import { Dialog } from '../look/controls.tsx';

export function LicencesDialog(): JSX.Element {
  return (
    <Dialog testId="licences-dialog" title="Open-source licences" cancel={{ testId: 'licences-dialog-cancel' }}>
      {null}
    </Dialog>
  );
}
