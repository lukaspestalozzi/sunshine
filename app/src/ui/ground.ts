import { computed, signal } from '@preact/signals';
import { settings } from '../state/settings';
import { type BoxName, boxes } from './boxes';
import { layout } from './layout';

/** The sizes of DESIGN.md (Layout & Spacing), in pt. */
const SIZES = {
  upright: { perDegree: 3, highest: 170, hours: 10 },
  wide: { perDegree: 3.7, highest: 170, hours: 12 },
  side: { perDegree: 3, highest: 78, hours: 4 },
};
/** The picture is never lower than this, however large the text. */
const LEAST_HIGHEST = 40;
/** The free space around the crosshair. */
const MARGIN = 25;
const GAP = 8;
/** The texts always get so much, in rem: one line and the buttons, which stand beside it in a wide or low window. */
const LEAST_BODY = { upright: 4, wide: 2.25, side: 2.25 };

/** The panel's width, the height of its texts, and the size of the text (1 rem), as the page measures them. */
export const panelSize = signal({ width: 0, body: 0, rem: 16 });

/** What of the width the picture can use: the phone's own edges are free (VIEW-10), in pt from the left. */
export const safeWidth = computed(() => {
  const { left = 0, right = panelSize.value.width } = boxes.value.get('room') ?? {};
  return { left, right };
});

/** The width of the sun's time. */
export const labelWidth = computed(() => 3.75 * panelSize.value.rem);
/** From the disc of the sun to the upper edge of its time. */
export const labelHeight = computed(() => 5 + 1.5 * panelSize.value.rem);

/** How the panel shares the window with the map (DESIGN.md, Layout & Spacing), in pt from the top of the window. */
export const ground = computed(() => {
  const { shape, height, crosshairTop } = layout.value;
  const { body, rem } = panelSize.value;
  const { perDegree, highest, hours } = SIZES[shape];
  const hoursHeight = hours + 1.25 * rem;
  // On a phone on its side, the open details take the space below the crosshair (VIEW-7).
  const margin = shape === 'side' && settings.detailsOpen.value ? 3 : MARGIN;
  const altitude = boxes.value.get('altitude');
  const free = Math.max(margin, altitude ? altitude.bottom - crosshairTop + GAP : 0);
  const top = crosshairTop + free + labelHeight.value + 10;
  const zero = height - body - hoursHeight;
  const arc = Math.min(highest, Math.max(LEAST_HIGHEST, zero - top));
  return {
    /** The line of 0° in the picture. */
    zero,
    hoursHeight,
    perDegree,
    /** How high the ridge and the path may rise above it. */
    arc,
    /** The highest place that the time of the sun can reach. */
    top: zero - arc - labelHeight.value - 10,
    /** What the texts may take before they scroll. */
    bodyLimit: Math.max(12 + LEAST_BODY[shape] * rem, height - hoursHeight - LEAST_HIGHEST - top),
  };
});

const HEAD: readonly BoxName[] = ['pill', 'information', 'notice'];

/** The height for a card between what stands above it and the crosshair or the panel, in pt (VIEW-11). */
const cardRoom = computed(() => {
  const { shape, crosshairTop } = layout.value;
  const { rem } = panelSize.value;
  const all = boxes.value;
  const room = all.get('room');
  if (!room) return 0;
  const above = Math.max(...HEAD.map((name) => all.get(name)?.bottom ?? 0));
  // The three places of the card in app.css.
  const isBeside = room.width >= 240 + 17 * rem;
  const isAltitudeBelow = (all.get('altitude')?.bottom ?? 0) > crosshairTop;
  if (shape === 'side' && !isBeside) return 0;
  const limit = isBeside ? ground.value.top - GAP : crosshairTop - (isAltitudeBelow ? 24 : 19 + 1.25 * rem);
  return limit - above - GAP;
});

const twoLines = computed(() => 3 * panelSize.value.rem);
const CARD_EDGES = 26;
export const hasCardRoom = computed(() => cardRoom.value >= CARD_EDGES + twoLines.value);

/** The button of the hint stands under its sentences or, in a low window, beside them. */
export const hasHintRoom = computed(() => {
  const inside = layout.value.shape === 'side' ? Math.max(48, twoLines.value) : 38 + twoLines.value;
  return cardRoom.value >= CARD_EDGES + inside;
});
