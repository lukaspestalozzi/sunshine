/**
 * The WebP decoder of the elevation tiles (ELEV-2, docs/web-architecture.md section 2): libwebp
 * compiled to WASM (`@jsquash/webp` 1.5.0), the same code in the page, the workers and Node. Only
 * the compilation of the module differs by environment, so the caller passes the compiled module.
 * libwebp's RGBA output is the stored samples: no colour management, no premultiplication.
 */
import decode, { init } from '@jsquash/webp/decode.js';
import type { WebpDecoder } from '../core/ports/webp-decoder';

type InitWithModule = (module: WebAssembly.Module) => Promise<void>;

export async function createWebpDecoder(module: WebAssembly.Module): Promise<WebpDecoder> {
  await (init as unknown as InitWithModule)(module);
  return async (bytes) => {
    // libwebp reads the whole buffer it is given, so pass exactly the file's bytes.
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    try {
      const image = await decode(buffer);
      return { width: image.width, height: image.height, data: image.data };
    } catch {
      return null;
    }
  };
}
