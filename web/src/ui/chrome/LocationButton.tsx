// The location button (POS-1; D4.11). A stub of package 04: the button with the readable states of
// its three states; package 28 writes it.

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';
import { IconButton } from '../look/controls.tsx';

export function LocationButton(): JSX.Element {
  const { location, platform } = useApp();
  const state = location.button.value;
  // 10.3: idle is `location_searching` and `steady`, waiting is `location_searching` and `pulsing` or
  // `dimmed`, ready is `my_location` and `steady`.
  const symbol = state === 'ready' ? 'my_location' : 'location_searching';
  const icon = state !== 'waiting' ? 'steady' : platform.env.reducedMotion() ? 'dimmed' : 'pulsing';
  return (
    <IconButton
      testId="location-button"
      icon={symbol}
      name="My location"
      onClick={() => {}}
      states={{ symbol, icon }}
    />
  );
}
