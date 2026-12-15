// The location button, the permission, positions and notices (POS-1 to POS-5, SITE-5; D4.10).
// A typed stub: package 28 writes it.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import type { Instant, LatLon } from '../core/types.ts';

export interface Fix {
  readonly position: LatLon;
  readonly accuracyM: number | null;
  readonly receivedAt: Instant;
  readonly fresh: boolean;
}

/** One per notice of POS-2 and POS-3; the owner lists them. */
export type LocationNoticeKind = string;

export interface LocationController {
  /** POS-1 */
  readonly button: ReadonlySignal<'idle' | 'waiting' | 'ready'>;
  /** POS-4 */
  readonly fix: ReadonlySignal<Fix | null>;
  readonly notice: ReadonlySignal<{ kind: LocationNoticeKind; text: string } | null>;
  /** `#setting-start-at-note` (POS-2) */
  readonly accessMissing: ReadonlySignal<boolean>;
  tap(): void;
}

/** Inert: the button is idle, there is no position and no notice, and a tap does nothing. */
export function createLocationController(ctx: AppContext): LocationController {
  return {
    button: signal<'idle' | 'waiting' | 'ready'>('idle'),
    fix: signal<Fix | null>(null),
    notice: signal<{ kind: LocationNoticeKind; text: string } | null>(null),
    accessMissing: signal(false),
    tap(): void {},
  };
}
