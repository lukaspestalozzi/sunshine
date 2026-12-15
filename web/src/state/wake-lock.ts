// `Keep screen on` (CFG-2; D4.10). A typed stub: package 22 writes it.

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';

export interface WakeLockController {
  readonly supported: boolean;
  readonly held: ReadonlySignal<boolean>;
}

/** Inert: whether the browser has a wake lock, and none is ever held. */
export function createWakeLockController(ctx: AppContext): WakeLockController {
  return {
    supported: ctx.platform.env.wakeLock.supported,
    held: signal(false),
  };
}
