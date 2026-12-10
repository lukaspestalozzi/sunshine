/**
 * The Node side of the WebP decoder (docs/web-architecture.md section 2): compiles libwebp's WASM
 * from the installed package once per process and hands it to the app's decoder (engine/webp.ts).
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { WebpDecoder } from '../../src/core/ports/webp-decoder';
import { createWebpDecoder } from '../../src/engine/webp';

let decoder: Promise<WebpDecoder> | undefined;

export function nodeWebpDecoder(): Promise<WebpDecoder> {
  if (decoder === undefined) {
    const require = createRequire(import.meta.url);
    const wasm = readFileSync(require.resolve('@jsquash/webp/codec/dec/webp_dec.wasm'));
    decoder = WebAssembly.compile(wasm).then(createWebpDecoder);
  }
  return decoder;
}
