// A location notice: one text, announced as a status message (POS-2, POS-3; D4.11). A stub of
// package 04; package 28 writes it.

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';

export function LocationNotice(): JSX.Element | null {
  const { location } = useApp();
  const notice = location.notice.value;
  if (notice === null) return null;
  return (
    <p data-testid="location-notice" role="status">
      {notice.text}
    </p>
  );
}
