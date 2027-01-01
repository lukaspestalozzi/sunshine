import { computed, signal } from '@preact/signals';
import { settings } from '../state/settings';
import { type BoxName, boxes } from './boxes';
import { type LabelPlace, placeOfLabel } from './label';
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
/** On a phone on its side, the open details take the space below the crosshair, up to its ring (VIEW-7). */
const LEAST_MARGIN = 14;
const GAP = 8;

/**
 * The panel as the page measures it: its width, the height of its texts, what the texts need at least (one line and
 * the row with the buttons), and the size of the text (1 rem).
 */
export const panelSize = signal({ width: 0, body: 0, leastBody: 0, rem: 16 });

// Single numbers, so that nothing is drawn again when another box changes, as the label at the crosshair does while the map moves.
const roomLeft = computed(() => boxes.value.get('room')?.left ?? 0);
const roomRight = computed(() => boxes.value.get('room')?.right ?? panelSize.value.width);
const labelBottom = computed(() => boxes.value.get('label')?.bottom);

/** What of the width the picture can use: the phone's own edges are free (VIEW-10), in pt from the left. */
export const safeWidth = computed(() => ({ left: roomLeft.value, right: roomRight.value }));

/** The free space at both sides of the sun's time, in pt. */
export const LABEL_PAD = 6;
/** The width of the sun's time. */
export const labelWidth = computed(() => 3.75 * panelSize.value.rem);
/** From the disc of the sun to the upper edge of its time. */
export const labelHeight = computed(() => 5 + 1.5 * panelSize.value.rem);

/** How the panel shares the window with the map (DESIGN.md, Layout & Spacing), in pt from the top of the window. */
export const ground = computed(() => {
  const { shape, height, crosshairTop } = layout.value;
  const { body, leastBody, rem } = panelSize.value;
  const { perDegree, highest, hours } = SIZES[shape];
  const hoursHeight = hours + 1.25 * rem;
  const margin = shape === 'side' && settings.detailsOpen.value ? LEAST_MARGIN : MARGIN;
  const free = Math.max(margin, labelBottom.value === undefined ? 0 : labelBottom.value - crosshairTop + GAP);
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
    bodyLimit: Math.max(leastBody, height - hoursHeight - LEAST_HIGHEST - top),
  };
});

const COLUMN: readonly BoxName[] = ['overlay', 'location', 'layers'];
/**
 * Where the sun's time ends at the right. In a low window, where buttons stand at its height, it ends before them, but it
 * never moves over the label at the crosshair for that (VIEW-11).
 */
export const lastOfTime = computed(() => {
  const isBeside = (name: BoxName) => (boxes.value.get(name)?.bottom ?? 0) > ground.value.top;
  const buttons = COLUMN.filter(isBeside).map((name) => (boxes.value.get(name) as DOMRect).left);
  const label = isBeside('label') ? (boxes.value.get('label') as DOMRect).right + labelWidth.value + 2 + LABEL_PAD : 0;
  return Math.min(roomRight.value, Math.max(label, Math.min(...buttons)));
});

const HEAD: readonly BoxName[] = ['pill', 'information', 'notice'];
const headBottom = computed(() => Math.max(...HEAD.map((name) => boxes.value.get(name)?.bottom ?? 0)));

let lastPlace: LabelPlace = { isAbove: true, isBesideNotice: false, left: 0, gap: 0, height: 0, isTwoLines: false };
/** The place of the label at the crosshair. It stays the same object until the place changes, so that nothing is drawn again. */
export const labelPlace = computed(() => {
  const all = boxes.value;
  const room = all.get('room');
  const crosshair = all.get('crosshair');
  if (!room || !crosshair) return lastPlace;
  const place = placeOfLabel({
    shape: layout.value.shape,
    rem: panelSize.value.rem,
    crosshair: { x: (crosshair.left + crosshair.right) / 2, y: layout.value.crosshairTop },
    room,
    headBottom: headBottom.value,
    pill: all.get('pill'),
    buttons: COLUMN.map((name) => all.get(name)).filter((one) => one !== undefined),
    hasNotice: all.has('notice') && !all.has('card'),
  });
  if (JSON.stringify(place) !== JSON.stringify(lastPlace)) lastPlace = place;
  return lastPlace;
});

/** The height for a card between what stands above it and the crosshair or the panel, in pt (VIEW-11). */
const cardRoom = computed(() => {
  const { shape, crosshairTop } = layout.value;
  const { rem } = panelSize.value;
  const all = boxes.value;
  const room = all.get('room');
  if (!room) return 0;
  // The three places of the card in app.css.
  const isBeside = room.width >= 240 + 17 * rem;
  const { isAbove, gap, height } = labelPlace.value;
  if (shape === 'side' && !isBeside) return 0;
  const limit = isBeside ? ground.value.top - GAP : isAbove ? crosshairTop - gap - height - GAP : crosshairTop - 24;
  return limit - headBottom.value - GAP;
});

/** How high the search may get in the wide layout: the line of sources and the notices stand under it, above the panel (VIEW-13). */
export const searchRoom = computed(() => {
  const all = boxes.value;
  const [pill, ...others] = HEAD.map((name) => all.get(name));
  const under = others.reduce((sum, one) => sum + (one ? one.height + GAP : 0), 0);
  return ground.value.top - GAP - under - (pill?.top ?? 0);
});

const twoLines = computed(() => 3 * panelSize.value.rem);
/** The card's empty edge and the room for a focus ring, above and below. */
const CARD_EDGES = 32;
export const hasCardRoom = computed(() => cardRoom.value >= CARD_EDGES + twoLines.value);

/** The button of the hint stands under its sentences or, in a low window, beside them. */
export const hasHintRoom = computed(() => {
  const inside = layout.value.shape === 'side' ? Math.max(48, twoLines.value) : 38 + twoLines.value;
  return cardRoom.value >= CARD_EDGES + inside;
});
