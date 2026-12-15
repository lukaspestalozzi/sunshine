// The search pill (VIEW-10, VIEW-2, EARTH-5; D4.11): it shows the crosshair's coordinates in the format
// of the setting `Coordinates` and opens `Search`. The text follows the camera every frame: it is bound
// to a computed signal, so each change of the camera writes the text at once, without a render of the
// pill. It is never cut off: where the pill is narrow it wraps after the comma between the two
// coordinates (each stays on one line), and the layout gives the pill the room its text needs. Its accessible name is the fixed `Search places` (LOOK-5).

import { useComputed } from '@preact/signals';
import type { JSX } from 'preact';
import { formatCoordinates } from '../../core/coords.ts';
import { useApp } from '../look/context.ts';
import { Icon } from '../look/Icon.tsx';

/** The text cut after each `, `: the pill wraps only there, so that a coordinate stays on one line. */
export function coordinateParts(text: string): [string, string] {
  const at = text.indexOf(', ');
  return at < 0 ? [text, ''] : [text.slice(0, at + 1), text.slice(at + 2)];
}

export function SearchPill(): JSX.Element {
  const { router, camera, settings } = useApp();
  const text = useComputed(() => formatCoordinates(camera.camera.value.centre, settings.values.value.coordinates));
  const first = useComputed(() => coordinateParts(text.value)[0]);
  const second = useComputed(() => coordinateParts(text.value)[1]);
  return (
    <button
      type="button"
      class="search-pill"
      data-testid="coordinates-label"
      aria-label="Search places"
      onClick={() => router.open('search')}
    >
      <Icon name="search" />
      <span data-testid="coordinates-text" class="search-pill-text">
        <span class="search-pill-part">{first}</span> <span class="search-pill-part">{second}</span>
      </span>
    </button>
  );
}
