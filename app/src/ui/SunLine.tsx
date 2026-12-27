import { useComputed } from '@preact/signals';
import { settings } from '../state/settings';
import type { Sun } from '../state/sun';
import { boxes } from './boxes';
import { Disc } from './Disc';
import { ground, labelHeight, labelWidth, panelSize } from './ground';
import { layout } from './layout';
import type { Picture } from './picture';

/** How far the line reaches (INFO-10), in pt from the middle of the crosshair to the middle of its small sun. */
const LENGTHS = { upright: 88, wide: 120, side: 52 };
/** On a phone on its side with open details. */
const SHORT = 42;
/** The line starts beside the ring of the crosshair and ends at the edge of the small sun. */
const START = 11;
const RADIUS = 8;
/** The free space between the small sun and what it must not cover. */
const GAP = 4;
/** What of the sun can be touched, from its middle. */
const GRIP = 24;

/** The line from the crosshair towards the sun (INFO-10). It ends before every control and before the ridge. */
export function SunLine({ sun, picture }: { sun: Pick<Sun, 'now' | 'state'>; picture: Picture }) {
  const end = useComputed(() => {
    if (sun.state.value === 'night') return null;
    const azimuth = (sun.now.value.azimuth * Math.PI) / 180;
    const [right, down] = [Math.sin(azimuth), -Math.cos(azimuth)];
    const { shape, crosshairTop } = layout.value;
    const { zero } = ground.value;
    const middle = panelSize.value.width / 2;
    const { x: sunX, y: sunY, labelTop, labelLeft } = picture.sun.value;
    const controls = [
      ...[...boxes.value].filter(([name]) => name !== 'room' && name !== 'altitude').map(([, box]) => box),
      {
        left: labelLeft,
        right: labelLeft + labelWidth.value,
        top: zero + labelTop,
        bottom: zero + labelTop + labelHeight.value,
      },
      { left: sunX - GRIP, right: sunX + GRIP, top: zero + sunY - GRIP, bottom: zero + sunY + GRIP },
    ];
    const space = RADIUS + GAP;
    const isFree = (length: number) => {
      const [x, y] = [middle + length * right, crosshairTop + length * down];
      if ([x - space, x, x + space].some((one) => y + space > zero - picture.heightAt(one))) return false;
      return controls.every(
        ({ left, right, top, bottom }) => x + space < left || x - space > right || y + space < top || y - space > bottom,
      );
    };
    const longest = shape === 'side' && settings.detailsOpen.value ? SHORT : LENGTHS[shape];
    const least = START + RADIUS;
    let length = least;
    while (length < longest && isFree(length + 1)) length++;
    return length > least ? { right, down, length } : null;
  });
  if (!end.value) return null;
  const { right, down, length } = end.value;
  const at = (distance: number) => `${(distance * right).toFixed(1)} ${(distance * down).toFixed(1)}`;
  const path = `M${at(START)}L${at(length - RADIUS)}`;
  return (
    <div class="sun-line">
      <svg width="1" height="1" aria-hidden="true">
        <path class="halo" d={path} />
        <path data-state={sun.state} d={path} />
      </svg>
      <span style={{ translate: `${length * right}px ${length * down}px` }}>
        <Disc radius={RADIUS} state={sun.state} />
      </span>
    </div>
  );
}
