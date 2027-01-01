import { computed, type ReadonlySignal } from '@preact/signals';
import { type Slope, sunOnSlope } from '../core/slope';
import { LOADING, type Result, UNAVAILABLE } from './result';
import type { Sun } from './sun';

/** The angle at which the sun meets the ground at the crosshair, and null where no sun does (LIGHT-4, INFO-9). */
export const followSunOnSlope = (
  { state, now }: Pick<Sun, 'state' | 'now'>,
  slope: ReadonlySignal<Result<Slope>>,
): ReadonlySignal<Result<number | null>> =>
  computed(() => {
    const [light, ground] = [state.value, slope.value];
    if (light === 'night' || light === 'shade') return { kind: 'known', value: null };
    if (light === 'unknown') return UNAVAILABLE;
    if (ground.kind === 'unknown') return ground;
    if (light === 'loading' || ground.kind === 'loading') return LOADING;
    return { kind: 'known', value: sunOnSlope(now.value, ground.value) };
  });
