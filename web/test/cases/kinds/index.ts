/**
 * The kind adapters of the web case runner: one for each kind of spec/cases/README.md section 3.
 *
 * Each adapter computes a case's values with the app's own code (TEST-4) and returns them under
 * the kind's field names; the engine (../engine) validates the case, serves its tiles, guards the
 * network and compares. The contract is in ../engine/adapter.ts, the fields in ../engine/kinds.ts.
 *
 * Every kind calls into `web/src/`: the sun and coordinate kinds through ./sun and ./geo, the
 * terrain kinds (elevation, horizon, sunshine at a point, sun periods, overlay) through their files.
 */
import type { AdapterRegistry } from '../engine/adapter';
import {
  coordinateSearchAdapter,
  coordinateTextAdapter,
  distanceAdapter,
  lv95ToWgs84Adapter,
  mapScaleAdapter,
  wgs84ToLv95Adapter,
} from './geo';
import { dayStepsAdapter, sunEventsAdapter, sunPositionAdapter } from './sun';
import { elevation } from './elevation';
import { heightBound } from './height-bound';
import { horizon } from './horizon';
import { overlay } from './overlay';
import { pointState } from './point-state';
import { sunPeriodsAdapter } from './sun-periods';
import { terrariumDecode } from './terrarium-decode';

export const adapters: AdapterRegistry = Object.freeze({
  'sun-position': sunPositionAdapter,
  'sun-events': sunEventsAdapter,
  'day-steps': dayStepsAdapter,
  'sun-periods': sunPeriodsAdapter,
  'terrarium-decode': terrariumDecode,
  elevation,
  horizon,
  'height-bound': heightBound,
  'point-state': pointState,
  overlay,
  'map-scale': mapScaleAdapter,
  'wgs84-to-lv95': wgs84ToLv95Adapter,
  'lv95-to-wgs84': lv95ToWgs84Adapter,
  'coordinate-text': coordinateTextAdapter,
  'coordinate-search': coordinateSearchAdapter,
  distance: distanceAdapter,
});
