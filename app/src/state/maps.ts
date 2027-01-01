import { computed, type ReadonlySignal, type Signal, signal } from '@preact/signals';
import { hasRouteData } from '../core/ski-routes';
import { hasWinterMap } from '../core/winter-map';
import type { Port } from '../platform/port';
import { settings } from './settings';
import { camera } from './view';

/** What an image on the map comes from, besides the elevation (SRC-1). */
export type ImageSource = 'openTopoMap' | 'winter' | 'routes';

/** The ski routes on top of the map (VIEW-16). */
export interface SkiRoutes {
  readonly isOn: ReadonlySignal<boolean>;
  /** Whether they are on and nothing is known of them under the crosshair (VIEW-17). */
  readonly isOutside: ReadonlySignal<boolean>;
  /** What keeps a part of them from the screen. The map says it. */
  readonly lack: Signal<'loading' | 'unavailable' | null>;
}

/** What the map shows (VIEW-14 to VIEW-17). */
export interface Maps {
  readonly hasWinter: ReadonlySignal<boolean>;
  /** An app that is offline shows it under the winter map, too. */
  readonly hasOpenTopoMap: ReadonlySignal<boolean>;
  /** Whether the winter map is chosen and has no picture of the place under the crosshair. */
  readonly isOutside: ReadonlySignal<boolean>;
  readonly routes: SkiRoutes;
  /** What is shown, the chosen map first. */
  readonly sources: ReadonlySignal<readonly ImageSource[]>;
}

export function followMaps({ keptTiles, isOnline }: Pick<Port, 'keptTiles' | 'isOnline'>): Maps {
  const hasWinter = computed(() => settings.map.value === 'Swiss winter map');
  const hasOpenTopoMap = computed(() => !hasWinter.value || (keptTiles !== undefined && !isOnline.value));
  const hasRoutes = settings.skiRoutes;
  return {
    hasWinter,
    hasOpenTopoMap,
    isOutside: computed(() => hasWinter.value && !hasWinterMap(camera.value, camera.value.zoom)),
    routes: { isOn: hasRoutes, isOutside: computed(() => hasRoutes.value && !hasRouteData(camera.value)), lack: signal(null) },
    sources: computed(() => {
      const isShown = { winter: hasWinter, openTopoMap: hasOpenTopoMap, routes: hasRoutes };
      return (['winter', 'openTopoMap', 'routes'] as const).filter((source) => isShown[source].value);
    }),
  };
}
