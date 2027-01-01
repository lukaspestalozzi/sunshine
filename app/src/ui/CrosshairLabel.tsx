import { useComputed } from '@preact/signals';
import { slopeText } from '../core/slope';
import type { GroundHere } from '../state/altitude';
import { box } from './boxes';
import { labelPlace } from './ground';
import { oneText } from './oneText';
import { texts, textOf } from './texts';

/** The altitude and the slope at the crosshair (INFO-1, INFO-12). A screen reader hears each on its own. */
export function CrosshairLabel({ ground: { altitude, slope } }: { ground: GroundHere }) {
  const height = useComputed(() => textOf(altitude.value, texts.metres));
  const steepness = useComputed(() => textOf(slope.value, slopeText));
  // One `…` or `unknown` is enough for the eye.
  const isOne = useComputed(() => altitude.value.kind !== 'known' && altitude.value.kind === slope.value.kind);
  const { left, isTwoLines, isBesideNotice } = labelPlace.value;
  return (
    <div
      class="crosshair-label"
      ref={box('label')}
      style={{ marginLeft: `${left}px` }}
      data-two-lines={isTwoLines}
      data-beside-notice={isBesideNotice}
    >
      <p class="altitude" {...oneText}>
        <span class="unseen">{texts.altitude} </span>
        {height}
      </p>
      {!isOne.value && <span aria-hidden="true">·</span>}
      <p class={isOne.value ? 'slope quiet' : 'slope'} {...oneText}>
        <span class="unseen">{texts.slope} </span>
        {steepness}
      </p>
    </div>
  );
}
