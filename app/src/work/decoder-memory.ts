/** In pages of 64 KiB: 32 MiB. One tile takes less than the 16 MiB that the decoder starts with. */
const MOST_PAGES = 512;

const HEADER_BYTES = 8;
const MEMORY_SECTION = 5;

/**
 * Lowers the limit of the decoder's memory from 2 GiB. A 32-bit web view, as on Android 10, sets the whole limit aside in its
 * 4 GiB of addresses, though at most 1 GiB (V8). With one decoder in each worker, too little was left for the heights.
 */
export function limitMemory(decoder: ArrayBuffer): ArrayBuffer {
  const bytes = new Uint8Array(decoder);
  let at = HEADER_BYTES;
  const next = () => bytes[at++] as number;
  /** A number in WebAssembly: 7 bits a byte, the lowest first, and the high bit where more follow. */
  const number = () => {
    let [value, shift, byte] = [0, 0, 0];
    do {
      byte = next();
      value += (byte & 0x7f) * 2 ** shift;
      shift += 7;
    } while (byte & 0x80);
    return value;
  };
  while (at < bytes.length) {
    const section = next();
    const end = number() + at;
    if (section === MEMORY_SECTION) {
      const [count, hasLimit] = [number(), next() === 1];
      number();
      if (count !== 1 || !hasLimit) break;
      const from = at;
      if (number() < MOST_PAGES) break;
      // As many bytes as before, so that nothing moves.
      for (let i = from; i < at; i++) bytes[i] = ((MOST_PAGES >> (7 * (i - from))) & 0x7f) | (i < at - 1 ? 0x80 : 0);
      return decoder;
    }
    at = end;
  }
  throw new Error('The decoder is another one: its memory has no limit to lower');
}
