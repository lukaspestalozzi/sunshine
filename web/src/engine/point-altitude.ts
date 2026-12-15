// The altitude at the crosshair, following the camera (INFO-1; D4.9). A typed stub: package 20
// writes it.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import type { Loadable } from './point.ts';

/** INFO-1, follows the camera. Inert: the altitude is being determined, for ever. */
export function createAltitudeSignal(ctx: AppContext): ReadonlySignal<Loadable<number>> {
  return signal<Loadable<number>>({ is: 'pending' });
}
