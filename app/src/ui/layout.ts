import { computed, type ReadonlySignal, signal } from '@preact/signals';
import type { Trail } from '../platform/port';
import { topPage } from '../state/trail';

export type Shape = 'upright' | 'side' | 'wide';

export interface Layout {
  readonly shape: Shape;
  /** The window's height in pt. */
  readonly height: number;
  /** The crosshair's distance from the top of the window in pt (DESIGN.md, Layout). */
  readonly crosshairTop: number;
}

/** The three layouts of DESIGN.md. A window too low for the upright one counts as a phone on its side. */
export function layoutOf(width: number, height: number): Layout {
  if (height < 480) return { shape: 'side', height, crosshairTop: 112 };
  if (width >= 840) return { shape: 'wide', height, crosshairTop: height * 0.4 };
  return { shape: 'upright', height, crosshairTop: height * 0.41 };
}

/** The layout of the window as it is now. */
export const layout = signal(layoutOf(innerWidth, innerHeight));

/** Whether the user can see the map: in the wide layout, a page stands beside it (VIEW-1). */
export const isMapOpen = ({ steps }: Trail): ReadonlySignal<boolean> =>
  computed(() => topPage(steps.value) === undefined || layout.value.shape === 'wide');
