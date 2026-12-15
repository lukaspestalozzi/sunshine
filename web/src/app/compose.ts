// Builds the app's services in the order of `AppContext` and gives the hook its sources (D4.5,
// D5.3). It starts nothing by itself: each service's factory does what its service needs.
//
// This file does not change with the packages that write the services. A package that needs
// another wiring does it inside its own factory.

import { createConnectivity } from '../data/connectivity.ts';
import { createElevationStore } from '../data/elevation.ts';
import { createMapTileLoader } from '../data/maptiles.ts';
import { createPlaceStore } from '../data/places.ts';
import { createRequestScheduler } from '../data/scheduler.ts';
import { createSettingsStore } from '../data/settings.ts';
import { createComputeClient } from '../engine/compute-client.ts';
import { createOverlayEngine } from '../engine/overlay-engine.ts';
import { createPointService } from '../engine/point.ts';
import { createEngineStats } from '../engine/stats.ts';
import { createWorks } from '../engine/works.ts';
import type { Platform } from '../platform/types.ts';
import { createCameraController } from '../state/camera.ts';
import { createLocationController } from '../state/location.ts';
import { createRouter } from '../state/router.ts';
import { createSearchController } from '../state/search.ts';
import { createTimeSelection } from '../state/selection.ts';
import { createWakeLockController } from '../state/wake-lock.ts';
import { installHook } from '../testhook/install.ts';
import type { AppContext } from './context.ts';

/** A service of the context: every member but the platform. */
export type Service = Exclude<keyof AppContext, 'platform'>;

/** One factory per service. */
export type Factories = { readonly [K in Service]: (ctx: AppContext) => AppContext[K] };

/** The services in the order in which they are built: the order of `AppContext` (D4.5). */
export const BUILD_ORDER: readonly Service[] = [
  'stats',
  'settings',
  'router',
  'connectivity',
  'scheduler',
  'mapTiles',
  'elevation',
  'compute',
  'places',
  'camera',
  'selection',
  'point',
  'overlay',
  'location',
  'search',
  'wakeLock',
  'works',
];

const FACTORIES: Factories = {
  stats: createEngineStats,
  settings: createSettingsStore,
  router: createRouter,
  connectivity: createConnectivity,
  scheduler: createRequestScheduler,
  mapTiles: createMapTileLoader,
  elevation: createElevationStore,
  compute: createComputeClient,
  places: createPlaceStore,
  camera: createCameraController,
  selection: createTimeSelection,
  point: createPointService,
  overlay: createOverlayEngine,
  location: createLocationController,
  search: createSearchController,
  wakeLock: createWakeLockController,
  works: createWorks,
};

export function composeApp(platform: Platform): AppContext {
  return composeWith(platform, FACTORIES);
}

/** `composeApp` with the factories given: the hook is installed, the services are built in `BUILD_ORDER`,
 *  and the hook gets its sources from them. */
export function composeWith(platform: Platform, factories: Factories): AppContext {
  // The hook first, so that the harness can reach the page whatever a factory does.
  const hook = installHook(platform);

  const built: { -readonly [K in keyof AppContext]?: AppContext[K] } = { platform };
  // While the services are built, the context names a service that is read too early (D4.5: a factory reads
  // only what stands above it while it is constructed).
  const ctx = {} as AppContext;
  const names: readonly (keyof AppContext)[] = ['platform', ...BUILD_ORDER];
  for (const name of names) {
    Object.defineProperty(ctx, name, {
      enumerable: true,
      configurable: true,
      get(): unknown {
        if (!Object.hasOwn(built, name)) {
          throw new Error(`composeApp: ${name} is read before it is built; a factory reads only what stands above it`);
        }
        return built[name];
      },
    });
  }
  const build = <K extends Service>(name: K): void => {
    built[name] = factories[name](ctx) as (typeof built)[K];
  };
  for (const name of BUILD_ORDER) build(name);
  // From here on the context is plain data.
  for (const name of names) {
    Object.defineProperty(ctx, name, { value: built[name], enumerable: true, writable: false, configurable: false });
  }
  Object.freeze(ctx);

  hook?.provide({
    camera: () => {
      const { centre, zoom } = ctx.camera.camera.value;
      return { centre, zoom, bearing: 0, tilt: 0 };
    },
    frames: (fromSeq) => ctx.stats.framesFrom(fromSeq),
    computations: () => [...ctx.stats.computations],
    positions: () => ctx.stats.positions,
    setHorizons: (horizons) => ctx.point.setStatedHorizons(horizons),
    setSun: (sun) => ctx.point.setStatedSun(sun),
    works: ctx.works,
  });
  return ctx;
}
