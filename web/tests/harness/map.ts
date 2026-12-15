// The map as the hook shows it (openspec/STEPS.md 6.12, 4.6): the camera, the frames, the overlay,
// the sun line, the strip, the position dot and the computations. Package 02 wrote the interface
// and the seed's switch; package 13 owns the file.

import type { LatLon } from '../../src/core/types.ts';
import type { ComputationRecord, FrameRecord } from '../../src/testhook/contract.ts';
import type { World, WorldPart } from './world.ts';

export interface MapPart extends WorldPart {
  /** For the world: whether the next page load records the overlay's colours of every frame (step 239).
   *  A scenario that needs them sets it before its launch. */
  recordOverlayColours: boolean;
  /** The camera now (4.6 item 3). */
  camera(): Promise<{ readonly centre: LatLon; readonly zoom: number }>;
  /** The frames that the map drew since a frame, in order (4.6 item 9). */
  frames(fromSeq?: number): Promise<FrameRecord[]>;
  /** The computations that the app started in this page load (4.6 item 11). */
  computations(): Promise<ComputationRecord[]>;
}

export function createMap(world: World): MapPart {
  return {
    recordOverlayColours: false,
    async camera() {
      const { centre, zoom } = await world.hook.camera();
      return { centre, zoom };
    },
    frames: (fromSeq = 0) => world.hook.frames(fromSeq),
    computations: () => world.hook.computations(),
  };
}
