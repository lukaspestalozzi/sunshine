// The overlay the map screen uses (SHADE-*). The overlay implementation (step 6) replaces the stub
// here with its own factory; nothing else in the UI needs to change.

import { StubOverlay, type OverlayFactory } from './overlay-contract';

export const overlayFactory: OverlayFactory = (host) => new StubOverlay(host);
