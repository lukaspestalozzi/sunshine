// The overlay the map screen uses (SHADE-*): the `Sun & shade` overlay of ui/overlay/.

import type { OverlayFactory } from './overlay-contract';
import { sunShadeOverlayFactory } from './overlay/overlay-controller';

export const overlayFactory: OverlayFactory = sunShadeOverlayFactory;
