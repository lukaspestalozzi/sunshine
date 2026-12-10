/**
 * SHADE-15: the `Sun & shade` cell size and step of the shade resolution selected now. The step is
 * also the time tape's step while `Sun & shade` is selected (TIME-8).
 */
import type { StepMinutes } from '../time';
import { isStepMinutes } from '../time';
import type { Settings } from './schema';

export interface SunShadeResolution {
  readonly cellPt: number;
  readonly stepMinutes: StepMinutes;
}

const PRESETS = {
  Fast: { cellPt: 4, stepMinutes: 10 },
  Normal: { cellPt: 2, stepMinutes: 5 },
  Detailed: { cellPt: 1, stepMinutes: 5 },
} as const satisfies Record<string, SunShadeResolution>;

export function sunShadeResolution(
  settings: Pick<Settings, 'shadeResolution' | 'customCellPt' | 'customStepMin'>,
): SunShadeResolution {
  if (settings.shadeResolution !== 'Custom') return PRESETS[settings.shadeResolution];
  // The stored values are checked when read (SET-19); a step that is no step of DOM-19 cannot reach here.
  const step = settings.customStepMin;
  return { cellPt: settings.customCellPt, stepMinutes: isStepMinutes(step) ? step : 5 };
}
