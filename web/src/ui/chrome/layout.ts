// The layout of the floating elements and their giving way (VIEW-10, VIEW-11; D4.11, D8 decision 2).
// A typed stub: package 25 writes it. Used by `MapScreen.tsx` only.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

export type LayoutKind = 'compact' | 'wide';

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface LayoutInput {
  readonly window: { readonly w: number; readonly h: number };
  readonly insets: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number };
  /** The size each floating element wants, by its test id, at the width the layout offers it. */
  readonly wanted: (testId: string, offeredWidth: number) => { readonly w: number; readonly h: number } | null;
}

export interface LayoutResult {
  readonly kind: LayoutKind;
  /** By test id. */
  readonly boxes: Readonly<Record<string, Box>>;
  /** The cards that scroll (VIEW-11). */
  readonly scrolling: readonly string[];
  /** What gave way entirely. */
  readonly hidden: readonly string[];
}

/** Pure (VIEW-10, VIEW-11, D8 decision 2). */
export function layout(input: LayoutInput): LayoutResult {
  throw new Error('not implemented: layout');
}
