import decode, { init } from '@jsquash/webp/decode.js';
import { type Heights, heightsOf } from '../core/terrain';

/** What a worker gets first: the decoder of elevation tiles (AD-6). */
export const startDecoder = (decoder: WebAssembly.Module) => init(decoder);

/** The heights of an elevation tile. Null when TERR-1 doesn't accept it as a tile. */
export async function readTile(data: ArrayBuffer): Promise<Heights | null> {
  const picture = await decode(data).catch((error: Error) => {
    if (error.message === 'Decoding error') return null;
    throw error;
  });
  return picture && heightsOf(picture.data, picture.width, picture.height);
}

/** A rejection would stay in the worker, while an error reaches the page. */
export function reportRejections(): void {
  self.onunhandledrejection = ({ reason }) => {
    throw reason;
  };
}
