/**
 * The kind adapters of the web case runner: one for each kind of spec/cases/README.md section 3.
 *
 * Each adapter computes a case's values with the app's own code (TEST-4) and returns them under
 * the kind's field names; the engine (../engine) validates the case, serves its tiles, guards the
 * network and compares. The contract is in ../engine/adapter.ts, the fields in ../engine/kinds.ts.
 *
 * A kind whose calculation does not exist yet keeps a stub that throws "not implemented", so its
 * cases fail, which is right before the app's code is written (SPEC 9.3). The calculations change
 * replaces each stub with a call into `web/src/`.
 */
import type { AdapterRegistry, KindAdapter } from '../engine/adapter';
import type { KindName } from '../engine/kinds';
import {
  coordinateSearchAdapter,
  coordinateTextAdapter,
  distanceAdapter,
  lv95ToWgs84Adapter,
  mapScaleAdapter,
  wgs84ToLv95Adapter,
} from './geo';
import { dayStepsAdapter, sunEventsAdapter, sunPositionAdapter } from './sun';

function notImplemented<K extends KindName>(kind: K): KindAdapter<K> {
  return () => Promise.reject(new Error(`not implemented: no adapter computes the kind ${kind} yet`));
}

export const adapters: AdapterRegistry = Object.freeze({
  'sun-position': sunPositionAdapter,
  'sun-events': sunEventsAdapter,
  'day-steps': dayStepsAdapter,
  'sun-periods': notImplemented('sun-periods'),
  'terrarium-decode': notImplemented('terrarium-decode'),
  elevation: notImplemented('elevation'),
  horizon: notImplemented('horizon'),
  'height-bound': notImplemented('height-bound'),
  'point-state': notImplemented('point-state'),
  overlay: notImplemented('overlay'),
  'map-scale': mapScaleAdapter,
  'wgs84-to-lv95': wgs84ToLv95Adapter,
  'lv95-to-wgs84': lv95ToWgs84Adapter,
  'coordinate-text': coordinateTextAdapter,
  'coordinate-search': coordinateSearchAdapter,
  distance: distanceAdapter,
});
