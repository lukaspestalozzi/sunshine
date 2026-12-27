import type { ReadonlySignal } from '@preact/signals';
import type { SkyState } from '../core/sunshine';

/** The sun as a disc that says what holds (INFO-10). */
export function Disc({ radius, state }: { radius: number; state: ReadonlySignal<SkyState> }) {
  return (
    <svg class="disc" width={2 * radius + 2} height={2 * radius + 2} viewBox={`${-radius - 1} ${-radius - 1} ${2 * radius + 2} ${2 * radius + 2}`} aria-hidden="true">
      <circle r={radius} data-state={state} />
    </svg>
  );
}
