/**
 * Decodes one lossless WebP elevation tile to its stored RGBA samples (ELEV-2): no colour
 * management, no premultiplication, no resampling. The app injects libwebp compiled to WASM
 * (engine/webp.ts), the same in the page, the workers and Node.
 */
export interface Rgba {
  readonly width: number;
  readonly height: number;
  /** width · height · 4 bytes, rows from the top. */
  readonly data: Uint8Array | Uint8ClampedArray;
}

/** Resolves with the image, or null when the bytes cannot be decoded. */
export type WebpDecoder = (bytes: Uint8Array) => Promise<Rgba | null>;
