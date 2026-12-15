// Pages, dialogs, history, back and Escape (VIEW-1 to VIEW-5, SITE-3; D4.10). A typed stub:
// package 18 writes it.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import { type ReadonlySignal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';

export type PageId = 'map' | 'settings' | 'custom-resolution' | 'search';

export interface Router {
  readonly page: ReadonlySignal<PageId>;
  /** Adds a history entry (SITE-3). */
  open(page: Exclude<PageId, 'map'>): void;
  /** One level back: the open dialog, else the page (VIEW-2, SITE-4). The browser's back and Escape call it. */
  back(): void;
  /** VIEW-3 */
  backToMap(): void;
  /** At most one dialog; `id` is its test id. Opening adds a history entry; closing takes it away. */
  readonly dialog: ReadonlySignal<string | null>;
  openDialog(id: string): void;
  closeDialog(): void;
  /** CFG-1: `Custom resolution` applies when its page is left. */
  onLeave(page: PageId, fn: () => void): () => void;
}

/** Inert: the map screen, no dialog, and nothing opens. */
export function createRouter(ctx: AppContext): Router {
  return {
    page: signal<PageId>('map'),
    open(): void {},
    back(): void {},
    backToMap(): void {},
    dialog: signal<string | null>(null),
    openDialog(): void {},
    closeDialog(): void {},
    onLeave: () => () => {},
  };
}
