/** SHADE-15: the `Sun & shade` cell size and step of each shade resolution preset. */
export type ShadeResolution = 'Fast' | 'Normal' | 'Detailed';

export interface ResolutionValues {
  /** The cell side c, pt. */
  readonly cellPt: number;
  /** The step of the day, minutes (DOM-19). */
  readonly stepMinutes: number;
}

export const SHADE_RESOLUTIONS: Readonly<Record<ShadeResolution, ResolutionValues>> = Object.freeze({
  Fast: { cellPt: 4, stepMinutes: 10 },
  Normal: { cellPt: 2, stepMinutes: 5 },
  Detailed: { cellPt: 1, stepMinutes: 5 },
});

/** SHADE-15: the cell size and step of the stored settings; `Custom` takes SET-11's values. */
export function resolutionOf(settings: {
  readonly shadeResolution: ShadeResolution | 'Custom';
  readonly customCellPt: number;
  readonly customStepMin: number;
}): ResolutionValues {
  if (settings.shadeResolution === 'Custom') {
    return { cellPt: settings.customCellPt, stepMinutes: settings.customStepMin };
  }
  return SHADE_RESOLUTIONS[settings.shadeResolution];
}
