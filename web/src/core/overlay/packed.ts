/**
 * Cell states in 2 bits each, four cells per byte (C.3: a kept day holds its steps this way): 0 not
 * computed (a cell another layer covers, SHADE-14), then CELL_SUN, CELL_SHADE, CELL_UNKNOWN.
 */

export function packStates(states: Uint8Array): Uint8Array {
  const packed = new Uint8Array(Math.ceil(states.length / 4));
  for (let i = 0; i < states.length; i++) {
    packed[i >> 2] = (packed[i >> 2] as number) | (((states[i] as number) & 3) << ((i & 3) << 1));
  }
  return packed;
}

export function packedState(packed: Uint8Array, i: number): number {
  return ((packed[i >> 2] as number) >> ((i & 3) << 1)) & 3;
}

export function unpackStates(packed: Uint8Array, count: number): Uint8Array {
  const states = new Uint8Array(count);
  for (let i = 0; i < count; i++) states[i] = packedState(packed, i);
  return states;
}

/** How many cells hold each state: [not computed, sun, shade, unknown]. */
export function stateCounts(packed: Uint8Array, count: number): [number, number, number, number] {
  const counts: [number, number, number, number] = [0, 0, 0, 0];
  for (let i = 0; i < count; i++) counts[packedState(packed, i) as 0 | 1 | 2 | 3]++;
  return counts;
}
