import { computed, type ReadonlySignal } from '@preact/signals';
import { hasWinterMap } from '../core/winter-map';
import type { Port } from '../platform/port';
import { settings } from './settings';
import { camera } from './view';

/** Which maps the screen shows (VIEW-14, VIEW-15). */
export interface Maps {
  readonly hasWinter: ReadonlySignal<boolean>;
  /** An app that is offline shows it under the winter map, too. */
  readonly hasOpenTopoMap: ReadonlySignal<boolean>;
  /** Whether the winter map is chosen and has no picture of the place under the crosshair. */
  readonly isOutside: ReadonlySignal<boolean>;
}

export function followMaps({ keptTiles, isOnline }: Pick<Port, 'keptTiles' | 'isOnline'>): Maps {
  const hasWinter = computed(() => settings.map.value === 'Swiss winter map');
  return {
    hasWinter,
    hasOpenTopoMap: computed(() => !hasWinter.value || (keptTiles !== undefined && !isOnline.value)),
    isOutside: computed(() => hasWinter.value && !hasWinterMap(camera.value, camera.value.zoom)),
  };
}
