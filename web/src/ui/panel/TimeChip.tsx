// The time chip, which opens the clock dialog (INFO-4; D4.11). A stub of package 04: the chip
// without its text; package 23 writes it.

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';

export function TimeChip(): JSX.Element {
  const { router } = useApp();
  return <button type="button" data-testid="selected-time" onClick={() => router.openDialog('time-dialog')} />;
}
