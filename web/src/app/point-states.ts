/**
 * How the crosshair's sunshine is shown: the state badge (SUN-6, UI-51), the sun line's style
 * (SUN-9) and the strip's steps (TIME-14). Pure rules over a sunshine state and the sun's upper edge.
 */
import { isNight, isOverlayNightStep } from '../core/sun';

/** DOM-26: the sunshine state of a place at an instant. */
export type SunshineState = 'sun' | 'shade' | 'unknown';
/** A state, or none yet: the source has not computed it (DOM-26 "not computed yet"). */
export type PointState = SunshineState | 'not computed';
/** UI-54: the states that the badge and the strip show, as the tests read them. */
export type DrawnState = SunshineState | 'night' | 'not computed';
export type SunLineStyle = 'solid' | 'dashed' | 'dotted';

/** SUN-6: the badge's state by the crosshair's state at the selected time and the sun's upper edge. */
export function badgeState(state: PointState, upperEdgeDeg: number): DrawnState {
  switch (state) {
    case 'sun':
      return 'sun';
    case 'shade':
      return isNight(upperEdgeDeg) ? 'night' : 'shade';
    case 'unknown':
    case 'not computed':
      return isOverlayNightStep(upperEdgeDeg) ? 'night' : state;
  }
}

/** UI-51 and SUN-6: the badge's text for each state. */
export const BADGE_TEXT: Readonly<Record<DrawnState, string>> = {
  sun: 'Sun',
  shade: 'Shade',
  night: 'Night',
  unknown: 'Unknown',
  'not computed': '…',
};

/** SUN-9: solid in sun, dashed in shade, dotted while unknown or not computed, unless the overlay's night. */
export function sunLineStyle(state: PointState, upperEdgeDeg: number): SunLineStyle {
  if (state === 'sun') return 'solid';
  if (state === 'shade') return 'dashed';
  return isOverlayNightStep(upperEdgeDeg) ? 'dashed' : 'dotted';
}

/** TIME-14: night at the crosshair overrides the source; every other step shows the source's state. */
export function stripState(upperEdgeDeg: number, source: PointState): DrawnState {
  return isNight(upperEdgeDeg) ? 'night' : source;
}
