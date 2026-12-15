// The WebP decoder (TERR-1): libwebp as WebAssembly, the same module in the browser's workers and
// in Node, so that a tile's bytes give the same pixels everywhere. It decodes "without colour
// conversion, premultiplied alpha or resampling": the RGBA that libwebp writes, unchanged.
//
// Only the decoder of the package is imported. The WebAssembly module is given by the caller,
// which is the one that can reach it: the page by an address of its own origin, Node by a file.

import decode, { init } from '@jsquash/webp/decode.js';

export interface WebpDecoder {
  decode(bytes: Uint8Array): Promise<{ width: number; height: number; rgba: Uint8ClampedArray }>;
}

/**
 * `wasm` is the decoder's module: a URL's bytes in the browser, the file's bytes in Node.
 * Rejects when the module cannot be compiled or started. A decoder's `decode` rejects for bytes
 * that are no WebP image (TERR-1: "a tile that does not decode").
 *
 * The package keeps one started module per realm: a later call replaces it for every decoder of
 * the realm. A realm (a worker, a test process) creates its decoder once.
 */
export async function createWebpDecoder(wasm: BufferSource | WebAssembly.Module): Promise<WebpDecoder> {
  const module = wasm instanceof WebAssembly.Module ? wasm : await WebAssembly.compile(wasm);
  // The package would fetch its own file where it is given no module. It is given this one, and
  // instantiates it without blocking: a page's main thread may not instantiate synchronously.
  await new Promise<void>((resolve, reject) => {
    init({
      instantiateWasm(imports: WebAssembly.Imports, started: (instance: WebAssembly.Instance) => void) {
        WebAssembly.instantiate(module, imports).then((instance) => {
          started(instance);
          resolve();
        }, reject);
        return {};
      },
    }).catch(reject);
  });
  return {
    async decode(bytes) {
      // The package takes a whole buffer. A view of a part of a larger one is copied, so that exactly
      // the tile's bytes are decoded. (The buffer's own `slice` copies; a view's may not: Node's Buffer.)
      const { buffer, byteOffset, byteLength } = bytes;
      const whole = byteOffset === 0 && byteLength === buffer.byteLength;
      const exact = whole ? buffer : buffer.slice(byteOffset, byteOffset + byteLength);
      const image = await decode(exact as ArrayBuffer);
      return { width: image.width, height: image.height, rgba: image.data };
    },
  };
}
