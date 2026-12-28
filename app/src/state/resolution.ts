import { computed } from '@preact/signals';
import { settings } from './settings';

const MINUTE_MS = 60_000;

/** How finely the overlay is computed: the side of its cells and the time from one step to the next (OVL-9). */
export interface Resolution {
  readonly cellPt: number;
  readonly stepMs: number;
}

export const RESOLUTION: Readonly<Record<'Fast' | 'Normal' | 'Detailed', Resolution>> = {
  Fast: { cellPt: 4, stepMs: 10 * MINUTE_MS },
  Normal: { cellPt: 2, stepMs: 5 * MINUTE_MS },
  Detailed: { cellPt: 1, stepMs: 5 * MINUTE_MS },
};

export const resolution = computed<Resolution>(() => {
  const name = settings.shadeResolution.value;
  if (name !== 'Custom') return RESOLUTION[name];
  return { cellPt: settings.customCell.value, stepMs: settings.customStep.value * MINUTE_MS };
});

/** The step of the selected time (INFO-5). */
export const stepMs = computed(() => (settings.overlay.value ? resolution.value.stepMs : RESOLUTION.Normal.stepMs));
