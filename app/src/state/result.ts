/** What the app knows about a value (AD-9). Nothing else may stand for "loading" or "unknown". */
export type Result<T> =
  | { readonly kind: 'loading' }
  | { readonly kind: 'unknown'; readonly reason: 'unavailable' | 'beyond the map' }
  | { readonly kind: 'known'; readonly value: T };

export const LOADING = { kind: 'loading' } as const;
export const UNAVAILABLE = { kind: 'unknown', reason: 'unavailable' } as const;
