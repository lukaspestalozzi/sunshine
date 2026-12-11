/**
 * The location button (LOC-1, LOC-2, UI-12, UI-37, UI-46, UI-52, UI-54): 48 × 48 pt on Paper, its
 * icon in Ink; `location_searching` while idle or waiting, `my_location` when ready. While waiting the
 * icon pulses (a CSS animation on real time, which is no work the tests wait for, STEPS.md 5.2), or
 * under the reduce-motion setting it is steady and dimmed. Read as `My location` in every state.
 */
import { useEffect, useState } from 'preact/hooks';
import type { Platform } from '../../ports/device';
import { useApp } from '../context';
import { Icon } from '../icons/Icon';
import './location.css';

function useReducedMotion(platform: Platform): boolean {
  const [reduced, setReduced] = useState(() => platform.reducedMotion());
  useEffect(() => platform.onReducedMotionChange(setReduced), [platform]);
  return reduced;
}

export function LocationButton() {
  const { location, ports } = useApp();
  const reduced = useReducedMotion(ports.platform);
  const state = location.button.value;
  const symbol = state === 'ready' ? 'my_location' : 'location_searching';
  const icon = state === 'waiting' ? (reduced ? 'dimmed' : 'pulsing') : 'steady';
  return (
    <button
      type="button"
      class="square-button location-button"
      data-testid="location-button"
      data-symbol={symbol}
      data-icon={icon}
      aria-label="My location"
      onClick={() => void location.tap()}
    >
      <Icon name={symbol} />
    </button>
  );
}
