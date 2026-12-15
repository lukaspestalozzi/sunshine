// The search pill with the crosshair's coordinates (VIEW-10, VIEW-2, EARTH-5; D4.11). A stub of
// package 04: the pill opens `Search`; the coordinates are package 25's.

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';

export function SearchPill(): JSX.Element {
  const { router } = useApp();
  return (
    <button
      type="button"
      data-testid="coordinates-label"
      aria-label="Search places"
      onClick={() => router.open('search')}
    >
      <span data-testid="coordinates-text" />
    </button>
  );
}
