import type { Shape } from './layout';

/** The label at the crosshair stands so far to the right of it, and so far above or below it (DESIGN.md, Crosshair). */
const BESIDE = 15;
const CLEAR = 9;
/** Where it begins further to the left, it stays clear of the ring. */
const CLEAR_OF_RING = 13;
const GAP = 8;
/** What the label takes around its text, in pt, and the text itself, in rem: `4478 m · unknown` is the longest one. */
const PADDING = { width: 16, height: 2 };
const LINE = 1.25;
const ONE_LINE = { width: 7.5, lines: 1 };
const TWO_LINES = { width: 3.5, lines: 2 };

interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface LabelSpace {
  readonly shape: Shape;
  /** The size of the text (1 rem). */
  readonly rem: number;
  readonly crosshair: { readonly x: number; readonly y: number };
  /** The room of app.css: the window less what its edges take. */
  readonly room: Box;
  /** The lower end of what stands above the crosshair at the left. */
  readonly headBottom: number;
  /** In a low window it reaches down to the label, which then stands lower. */
  readonly pill: Box | undefined;
  /** The switch and the round buttons under it. */
  readonly buttons: readonly Box[];
  /** A notice, and no card. */
  readonly hasNotice: boolean;
}

export interface LabelPlace {
  readonly isAbove: boolean;
  /** The notice stands at the left of the label. */
  readonly isBesideNotice: boolean;
  /** From the edge of what floats on the map. */
  readonly left: number;
  /** From the crosshair up or down to the label. */
  readonly gap: number;
  readonly height: number;
  readonly isTwoLines: boolean;
}

/**
 * Where the label at the crosshair stands, with room for its longest text, so that nothing moves with the text. The
 * thresholds are those of the container queries in app.css.
 */
export function placeOfLabel({ shape, rem, crosshair, room, headBottom, pill, buttons, hasNotice }: LabelSpace): LabelPlace {
  const edge = shape === 'wide' ? 24 : 12;
  const width = room.right - room.left;
  const height = room.bottom - room.top;
  const isWide = width >= 240 + 17 * rem;
  const isAbove = isWide || height >= 165 + 22.5 * rem;
  const isBesideNotice = hasNotice && shape !== 'side' && !isWide && width >= 10 * rem && height >= 4 * rem && height < 10 * rem;
  const isRightHalf = !isAbove && (shape === 'side' || isBesideNotice);
  const start = crosshair.x + BESIDE;

  const at = (least: number, { width, lines }: typeof ONE_LINE) => {
    const box = { width: PADDING.width + width * rem, height: PADDING.height + lines * LINE * rem };
    const isUnderPill = isAbove && pill !== undefined && pill.right + GAP > start;
    const gap = isUnderPill ? Math.min(least, crosshair.y - box.height - pill.bottom - GAP) : least;
    const below = isRightHalf ? crosshair.y + gap : Math.max(crosshair.y + gap, headBottom + GAP);
    const top = isAbove ? crosshair.y - gap - box.height : below;
    const beside = buttons.filter((button) => button.top < top + box.height && button.bottom > top);
    const right = Math.min(room.right - edge, ...beside.map((button) => button.left - GAP));
    return { gap, height: box.height, isTwoLines: lines === 2, last: right - box.width };
  };
  const place = ({ gap, height, isTwoLines }: ReturnType<typeof at>, left: number) => ({
    isAbove,
    isBesideNotice,
    left: Math.max(0, left - room.left - edge),
    gap,
    height,
    isTwoLines,
  });

  const usual = at(CLEAR, ONE_LINE);
  if (usual.last >= start) return place(usual, start);
  if (isRightHalf) {
    // Beside the button in two lines, else below it, and only without room there further to the left.
    const low = Math.max(CLEAR, ...buttons.map((button) => button.bottom + GAP - crosshair.y));
    const others = [at(CLEAR, TWO_LINES), at(low, ONE_LINE), at(low, TWO_LINES)];
    const best = others.find(({ last }) => last >= start) ?? at(low, TWO_LINES);
    return place(best, Math.min(start, best.last));
  }
  const moved = at(CLEAR_OF_RING, ONE_LINE);
  if (moved.last >= room.left + edge) return place(moved, Math.min(start, moved.last));
  const two = at(CLEAR_OF_RING, TWO_LINES);
  return place(two, Math.min(start, two.last));
}
