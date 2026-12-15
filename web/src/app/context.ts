// The app's services (D4.5). `compose.ts` builds them in the order in which they stand here.

import type { Connectivity } from '../data/connectivity.ts';
import type { ElevationStore } from '../data/elevation.ts';
import type { MapTileLoader } from '../data/maptiles.ts';
import type { PlaceStore } from '../data/places.ts';
import type { RequestScheduler } from '../data/scheduler.ts';
import type { SettingsStore } from '../data/settings.ts';
import type { ComputeClient } from '../engine/compute-client.ts';
import type { OverlayEngine } from '../engine/overlay-engine.ts';
import type { PointService } from '../engine/point.ts';
import type { EngineStats } from '../engine/stats.ts';
import type { Works } from '../engine/works.ts';
import type { Platform } from '../platform/types.ts';
import type { CameraController } from '../state/camera.ts';
import type { LocationController } from '../state/location.ts';
import type { Router } from '../state/router.ts';
import type { SearchController } from '../state/search.ts';
import type { TimeSelection } from '../state/selection.ts';
import type { WakeLockController } from '../state/wake-lock.ts';

/** The seed's type, for the layers that may import this file but not the hook's contract (D3): `engine/point.ts`. */
export type { HarnessSeed } from '../testhook/contract.ts';

export interface AppContext {
  // in the order in which compose.ts builds them; a factory reads only what stands above it while it is
  // constructed, and may read anything below it later, when it is called
  /** D5.1 */
  readonly platform: Platform;
  /** D4.8 */
  readonly stats: EngineStats;
  /** D4.6 */
  readonly settings: SettingsStore;
  /** D4.10 */
  readonly router: Router;
  /** D4.7 */
  readonly connectivity: Connectivity;
  /** D4.7 */
  readonly scheduler: RequestScheduler;
  /** D4.7 */
  readonly mapTiles: MapTileLoader;
  /** D4.7 */
  readonly elevation: ElevationStore;
  /** D4.8 */
  readonly compute: ComputeClient;
  /** D4.6 */
  readonly places: PlaceStore;
  /** D4.10 */
  readonly camera: CameraController;
  /** D4.10 */
  readonly selection: TimeSelection;
  /** D4.9 */
  readonly point: PointService;
  /** D4.9 */
  readonly overlay: OverlayEngine;
  /** D4.10 */
  readonly location: LocationController;
  /** D4.10 */
  readonly search: SearchController;
  /** D4.10 */
  readonly wakeLock: WakeLockController;
  /** D4.8 */
  readonly works: Works;
}
// Every service file exports `export function create<Name>(ctx: AppContext): <Name>`.
