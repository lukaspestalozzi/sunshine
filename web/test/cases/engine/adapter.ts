/**
 * The contract between the case engine and the kind adapters (TEST-4).
 *
 * An adapter computes the values of one case of its kind by calling the app's own code, the
 * code that the app uses and not a copy, and returns them under the names of the kind's fields
 * (kinds.ts). It does not compare anything: the engine compares every field of `[expected]` with
 * the case's tolerance. An adapter builds the app's services afresh for each case, with
 * `ctx.tiles.source` injected as the elevation source, so that each case starts with empty tile
 * caches (README 2.4).
 */
import type { ComputedOf, InputOf, KindName } from './kinds';
import type { CaseTiles } from './tiles';
import type { Instant } from './times';

export interface CaseContext {
  /** The case folder's name. */
  readonly name: string;
  readonly kind: KindName;
  /** The tile sets of B.11 that the case may read. */
  readonly dem: readonly string[];
  /**
   * The case's zone, when it has one: the device's zone for the whole computation (README 2.3).
   * While the case runs, the process's own zone (TZ) is set to it as well.
   */
  readonly zone: string | undefined;
  /** A time of the case's input (README 2.3), read on the case's date in its zone. */
  instant(text: string): Instant;
  /** The case's elevation tiles: the source to inject, and every tile read (README 2.4). */
  readonly tiles: CaseTiles;
  /** Aborted when the case runs out of time; pass it on to long computations. */
  readonly signal: AbortSignal;
}

/** Computes the values of one case of kind K. */
export type KindAdapter<K extends KindName> = (input: InputOf<K>, ctx: CaseContext) => Promise<ComputedOf<K>>;

/** One adapter for every kind of the table, and no other. */
export type AdapterRegistry = { readonly [K in KindName]: KindAdapter<K> };
