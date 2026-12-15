// The debug box (CFG-4, LOOK-2, VIEW-11; D4.11). The map screen shows it while a debug switch is on.
//
// It gives the lines of the groups whose switch is on (`debug-lines.ts`), one block per line as
// `<label>: <value>`, set in the Mono cut (`type.css`) and wrapped where a line is wider than the box.
// The values are the statistics' latest since the launch (`ctx.stats.lines`); the producers set them.
//
// Giving way (VIEW-11): the layout cuts the box to its slot when room runs short and hides it below one
// line (package 25); the box never scrolls (its overflow is hidden, CFG-4). It cuts line by line: a line
// that its box does not hold whole is not drawn, so no half line shows. The lines that hold no value yet
// give way before those that do.
//
// While `Agreement check` is on, the box runs the check (`engine/agreement.ts`): it starts when the
// switch turns on, or when the box appears with the switch on, and stops when either ends.

import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { startAgreementCheck } from '../../engine/agreement.ts';
import { useApp } from '../look/context.ts';
import { cutOrder, debugLines, lineText } from './debug-lines.ts';

/** Hides the lines that the box does not hold whole: those that end below the edge where it cuts its
 *  content (its padding box). While the box is cut, the lines that hold no value yet move to its end, so
 *  that they give way before those that do (`cutOrder`); their order does not change the box's height. */
function cutLines(box: HTMLElement): void {
  const cut = box.scrollHeight > box.clientHeight + 0.5;
  for (const line of box.children) {
    const el = line as HTMLElement;
    const order = String(cutOrder(el.dataset.unset === undefined, cut));
    if (el.style.order !== order) el.style.order = order;
  }
  const frame = box.getBoundingClientRect();
  const bottom = frame.top + box.clientTop + box.clientHeight;
  for (const line of box.children) {
    const el = line as HTMLElement;
    const whole = el.getBoundingClientRect().bottom <= bottom + 0.5;
    const visibility = whole ? '' : 'hidden';
    if (el.style.visibility !== visibility) el.style.visibility = visibility;
  }
}

export function DebugBox(): JSX.Element {
  const ctx = useApp();
  const { settings, stats } = ctx;
  const s = settings.values.value;
  const lines = debugLines(s, stats.lines.value, (label) => stats.groupOf?.(label));
  const agreement = s.debugAgreement;
  const root = useRef<HTMLElement>(null);

  // CFG-4 `Agreement check`: runs while its switch is on.
  useEffect(() => (agreement ? startAgreementCheck(ctx) : undefined), [agreement]);

  // After every render, and whenever the box's size changes (the layout cuts it or lets it grow).
  useLayoutEffect(() => {
    if (root.current !== null) cutLines(root.current);
  });
  useLayoutEffect(() => {
    const box = root.current;
    if (box === null) return;
    const resized = new ResizeObserver(() => cutLines(box));
    resized.observe(box);
    return () => resized.disconnect();
  }, []);

  return (
    <section
      data-testid="debug-box"
      class="card chrome-card"
      aria-label="Debug"
      ref={root}
      style={{
        overflow: 'hidden',
        padding: '0.5rem 0.75rem',
        fontSize: 'var(--text-min)',
        lineHeight: 'var(--line)',
        overflowWrap: 'anywhere',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {lines.map((line) => (
        <div key={`${line.group} ${line.label}`} data-unset={line.set ? undefined : ''} style={{ flexShrink: 0 }}>
          {lineText(line)}
        </div>
      ))}
    </section>
  );
}
