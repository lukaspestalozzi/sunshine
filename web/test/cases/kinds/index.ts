/**
 * The kind adapters of the web case runner: one for each kind of spec/cases/README.md section 3.
 *
 * Each adapter computes a case's values with the app's own code (TEST-4) and returns them under
 * the kind's field names; the engine (../engine) validates the case, serves its tiles, guards the
 * network and compares. The contract is in ../engine/adapter.ts, the fields in ../engine/kinds.ts.
 *
 * No calculation exists yet, so every adapter throws "not implemented" and every case fails,
 * which is right before the app's code is written (SPEC 9.3). The calculations change replaces
 * each stub with a call into `web/src/`.
 */
import type { AdapterRegistry, KindAdapter } from '../engine/adapter';
import type { KindName } from '../engine/kinds';

function notImplemented<K extends KindName>(kind: K): KindAdapter<K> {
  return () => Promise.reject(new Error(`not implemented: no adapter computes the kind ${kind} yet`));
}

export const adapters: AdapterRegistry = Object.freeze({
  'sun-position': notImplemented('sun-position'),
  'sun-events': notImplemented('sun-events'),
  'day-steps': notImplemented('day-steps'),
  'sun-periods': notImplemented('sun-periods'),
  'terrarium-decode': notImplemented('terrarium-decode'),
  elevation: notImplemented('elevation'),
  horizon: notImplemented('horizon'),
  'height-bound': notImplemented('height-bound'),
  'point-state': notImplemented('point-state'),
  overlay: notImplemented('overlay'),
  'map-scale': notImplemented('map-scale'),
  'wgs84-to-lv95': notImplemented('wgs84-to-lv95'),
  'lv95-to-wgs84': notImplemented('lv95-to-wgs84'),
  'coordinate-text': notImplemented('coordinate-text'),
  'coordinate-search': notImplemented('coordinate-search'),
  distance: notImplemented('distance'),
});
