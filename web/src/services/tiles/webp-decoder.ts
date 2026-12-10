/**
 * The WebP decoder of the page and of the engine workers (ELEV-2, architecture section 2): libwebp in
 * WASM (`@jsquash/webp`). The package loads its module from the site's own file (the build emits it
 * beside the scripts, WEB-6); the case runner and the unit tests compile it themselves (engine/webp.ts).
 * libwebp's RGBA output is the stored samples: no colour management, no premultiplication.
 */
import decode, { init } from '@jsquash/webp/decode.js';
import type { WebpDecoder } from '../../core/ports/webp-decoder';
import type { Work } from '../../ports/work';

/** A decoder whose loading and decoding hold work tokens (STEPS.md 5.2: WebAssembly, decoding). */
export function packagedWebpDecoder(work: Work, label: string): WebpDecoder {
  let ready: Promise<void> | null = null;
  return (bytes) => {
    ready ??= work.track(`${label}: decoder`, init());
    return work.track(
      label,
      ready.then(async () => {
        // libwebp reads the whole buffer it is given, so pass exactly the file's bytes.
        const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
        try {
          const image = await decode(buffer);
          return { width: image.width, height: image.height, data: image.data };
        } catch {
          return null;
        }
      }),
    );
  };
}
