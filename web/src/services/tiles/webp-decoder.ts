/**
 * The WebP decoder of the page and of the engine workers (ELEV-2, architecture section 2): libwebp in
 * WASM (`@jsquash/webp`). The package loads its module from the site's own file (the build emits it
 * beside the scripts, WEB-6); the case runner and the unit tests compile it themselves (engine/webp.ts).
 * libwebp's RGBA output is the stored samples: no colour management, no premultiplication.
 *
 * The page and each worker load the module themselves, each once; the browser's HTTP cache usually
 * answers all but the first. A load that failed (the file did not arrive) is not kept: the next tile
 * loads the module anew (review B8), and a tile that the failed load could not decode is unavailable
 * (the decoder rejects), not undecodable.
 */
import decode, { init } from '@jsquash/webp/decode.js';
import type { WebpDecoder } from '../../core/ports/webp-decoder';
import type { Work } from '../../ports/work';

/** The package's two functions, which the unit tests replace. */
export interface WebpCodec {
  /** Starts a load of the module; a later call starts a new load. */
  init(): Promise<void>;
  /** Rejects with `Decoding error` for bytes it cannot decode, with another error when the module did not load. */
  decode(
    buffer: ArrayBuffer,
  ): Promise<{ readonly width: number; readonly height: number; readonly data: Uint8ClampedArray }>;
}

const JSQUASH: WebpCodec = { init: () => init(), decode: (buffer) => decode(buffer) };

/** jsquash's error for bytes that libwebp cannot decode. */
const DECODING_ERROR = 'Decoding error';

/** A decoder whose loading and decoding hold work tokens (STEPS.md 5.2: WebAssembly, decoding). */
export function packagedWebpDecoder(work: Work, label: string, codec: WebpCodec = JSQUASH): WebpDecoder {
  let ready: Promise<void> | null = null;
  const load = (): Promise<void> => {
    const attempt = work.track(`${label}: decoder`, codec.init());
    ready = attempt;
    attempt.catch(() => {
      if (ready === attempt) ready = null;
    });
    return attempt;
  };
  return (bytes) => {
    const loading = ready ?? load();
    return work.track(
      label,
      loading.then(async () => {
        // libwebp reads the whole buffer it is given, so pass exactly the file's bytes.
        const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
        try {
          const image = await codec.decode(buffer);
          return { width: image.width, height: image.height, data: image.data };
        } catch (error) {
          if (error instanceof Error && error.message === DECODING_ERROR) return null;
          // The module did not load: the next tile loads it anew.
          if (ready === loading) ready = null;
          throw error;
        }
      }),
    );
  };
}
