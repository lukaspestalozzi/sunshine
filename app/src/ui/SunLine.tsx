import { useComputed } from '@preact/signals';
import { settings } from '../state/settings';
import type { Sun } from '../state/sun';
import { boxes } from './boxes';
import { Disc } from './Disc';
import { ground, labelHeight, labelWidth, panelSize } from './ground';
import { layout } from './layout';
import type { Picture } from './picture';

/** How far the line reaches while the sun stands at 0° (INFO-10), in pt from the crosshair to the middle of its small sun. */
const LENGTHS = { upright: 120, wide: 160, side: 70 };
/** On a phone on its side with open details. */
const SHORT = 42;
/** However high the sun stands, the line can still be seen. */
const LEAST = 24;
/** The line starts beside the ring of the crosshair and ends at the edge of the small sun. */
const START = 11;
const RADIUS = 8;
/** The free space between the small sun and what it must not cover. */
const GAP = 4;
/** What of the sun can be touched, from its middle. */
const GRIP = 24;

/**
 * The line from the crosshair towards the sun (INFO-10). It looks like a pointer to the sky seen from above: longest while
 * the sun stands low, short while it stands high. It ends before every control and before the ridge.
 */
export function SunLine({ sun, picture }: { sun: Pick<Sun, 'now' | 'state'>; picture: Picture }) {
  const end = useComputed(() => {
    if (sun.state.value === 'night') return null;
    const { azimuth: degrees, elevation } = sun.now.value;
    const azimuth = (degrees * Math.PI) / 180;
    const [right, down] = [Math.sin(azimuth), -Math.cos(azimuth)];
    const { shape, crosshairTop } = layout.value;
    const { zero } = ground.value;
    const middle = panelSize.value.width / 2;
    const { x: sunX, y: sunY, labelTop, labelLeft } = picture.sun.value;
    const controls = [
      ...[...boxes.value].filter(([name]) => !['room', 'crosshair', 'label'].includes(name)).map(([, box]) => box),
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
    const atZero = shape === 'side' && settings.detailsOpen.value ? SHORT : LENGTHS[shape];
    const whole = Math.max(LEAST, atZero * (1 - Math.max(0, elevation) / 90));
    const least = START + RADIUS;
    let length = least;
    while (length < whole && isFree(Math.min(whole, length + 1))) length = Math.min(whole, length + 1);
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
